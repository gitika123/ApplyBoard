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

/**
 * List applications for the authenticated user.
 * Optional query param: status — uses StatusByOwner GSI for partition+status lookup.
 * Without status — queries primary table (PK = cognito-username).
 */
exports.handler = metricScope((metrics) => async (event, context) => {
  metrics.setNamespace("ApplyBoard");
  metrics.putDimensions({ Service: "listApplications" });
  metrics.setProperty("RequestId", context.awsRequestId);

  const owner = getOwner(event);
  if (!owner) {
    metrics.putMetric("Error", 1, Unit.Count);
    return response(401, { message: "Unauthorized" });
  }

  const status =
    event.queryStringParameters && event.queryStringParameters.status
      ? event.queryStringParameters.status.toUpperCase()
      : null;

  try {
    let data;
    if (status) {
      data = await docClient
        .query({
          TableName: TABLE_NAME,
          IndexName: "StatusByOwner",
          KeyConditionExpression: "#owner = :owner AND #status = :status",
          ExpressionAttributeNames: {
            "#owner": "cognito-username",
            "#status": "status",
          },
          ExpressionAttributeValues: {
            ":owner": owner,
            ":status": status,
          },
        })
        .promise();
    } else {
      data = await docClient
        .query({
          TableName: TABLE_NAME,
          KeyConditionExpression: "#owner = :owner",
          ExpressionAttributeNames: { "#owner": "cognito-username" },
          ExpressionAttributeValues: { ":owner": owner },
        })
        .promise();
    }

    // Newest updates first for interview board UX
    const items = (data.Items || []).sort((a, b) =>
      (b.updatedAt || "").localeCompare(a.updatedAt || "")
    );

    metrics.putMetric("Success", 1, Unit.Count);
    metrics.putMetric("ItemCount", items.length, Unit.Count);
    return response(200, { Items: items, Count: items.length });
  } catch (err) {
    metrics.putMetric("Error", 1, Unit.Count);
    console.error(err.message);
    return response(400, { message: err.message });
  }
});
