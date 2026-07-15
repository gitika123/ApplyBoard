const AWSXRay = require("aws-xray-sdk-core");
const AWS = AWSXRay.captureAWS(require("aws-sdk"));
const { metricScope, Unit } = require("aws-embedded-metrics");

const { TABLE_NAME, ENDPOINT_OVERRIDE, REGION } = process.env;
const options = { region: REGION };
AWS.config.update({ region: REGION });
if (ENDPOINT_OVERRIDE) options.endpoint = ENDPOINT_OVERRIDE;

const docClient = new AWS.DynamoDB.DocumentClient(options);

const response = (statusCode, body, additionalHeaders) => ({
  statusCode,
  body: JSON.stringify(body),
  headers: {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "*",
    ...additionalHeaders,
  },
});

function getOwner(event) {
  const auth = event.requestContext && event.requestContext.authorizer;
  if (auth && auth.claims) return auth.claims["cognito:username"];
  return null;
}

function isValidId(id) {
  return typeof id === "string" && /^[\w-]+$/.test(id);
}

exports.handler = metricScope((metrics) => async (event, context) => {
  metrics.setNamespace("ApplyBoard");
  metrics.putDimensions({ Service: "getApplication" });
  metrics.setProperty("RequestId", context.awsRequestId);

  const owner = getOwner(event);
  const id = event.pathParameters && event.pathParameters.id;
  if (!owner || !isValidId(id)) {
    metrics.putMetric("Error", 1, Unit.Count);
    return response(400, { message: "Invalid request" });
  }

  try {
    const data = await docClient
      .get({
        TableName: TABLE_NAME,
        Key: { "cognito-username": owner, id },
      })
      .promise();
    if (!data.Item) {
      metrics.putMetric("Error", 1, Unit.Count);
      return response(404, { message: "Application not found" });
    }
    metrics.putMetric("Success", 1, Unit.Count);
    return response(200, data);
  } catch (err) {
    metrics.putMetric("Error", 1, Unit.Count);
    return response(400, { message: err.message });
  }
});
