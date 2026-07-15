const AWSXRay = require("aws-xray-sdk-core");
const AWS = AWSXRay.captureAWS(require("aws-sdk"));
const { metricScope, Unit } = require("aws-embedded-metrics");

const { TABLE_NAME, ENDPOINT_OVERRIDE, REGION } = process.env;
const options = { region: REGION };
AWS.config.update({ region: REGION });
if (ENDPOINT_OVERRIDE) options.endpoint = ENDPOINT_OVERRIDE;

const docClient = new AWS.DynamoDB.DocumentClient(options);
const VALID_STATUSES = new Set([
  "SAVED",
  "APPLIED",
  "OA",
  "PHONE",
  "ONSITE",
  "OFFER",
  "REJECTED",
  "WITHDRAWN",
]);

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

function parseBody(event) {
  if (!event.body) return {};
  return typeof event.body === "string" ? JSON.parse(event.body) : event.body;
}

function isValidId(id) {
  return typeof id === "string" && /^[\w-]+$/.test(id);
}

exports.handler = metricScope((metrics) => async (event, context) => {
  metrics.setNamespace("ApplyBoard");
  metrics.putDimensions({ Service: "updateStatus" });
  metrics.setProperty("RequestId", context.awsRequestId);

  const owner = getOwner(event);
  const id = event.pathParameters && event.pathParameters.id;
  const body = parseBody(event);
  const status = body.status;

  if (!owner || !isValidId(id) || !VALID_STATUSES.has(status)) {
    metrics.putMetric("Error", 1, Unit.Count);
    return response(400, {
      message:
        "status must be one of SAVED|APPLIED|OA|PHONE|ONSITE|OFFER|REJECTED|WITHDRAWN",
    });
  }

  try {
    const data = await docClient
      .update({
        TableName: TABLE_NAME,
        Key: { "cognito-username": owner, id },
        UpdateExpression: "SET #status = :status, #updatedAt = :updatedAt",
        ExpressionAttributeNames: {
          "#status": "status",
          "#updatedAt": "updatedAt",
        },
        ExpressionAttributeValues: {
          ":status": status,
          ":updatedAt": new Date().toISOString(),
        },
        ConditionExpression: "attribute_exists(id)",
        ReturnValues: "ALL_NEW",
      })
      .promise();
    metrics.putMetric("Success", 1, Unit.Count);
    return response(200, data);
  } catch (err) {
    metrics.putMetric("Error", 1, Unit.Count);
    const code = err.code === "ConditionalCheckFailedException" ? 404 : 400;
    return response(code, { message: err.message });
  }
});
