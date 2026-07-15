const AWSXRay = require("aws-xray-sdk-core");
const AWS = AWSXRay.captureAWS(require("aws-sdk"));
const { metricScope, Unit } = require("aws-embedded-metrics");
const { v1: uuidv1 } = require("uuid");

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
const VALID_PRIORITIES = new Set(["P0", "P1", "P2"]);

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
  if (!event.body) return null;
  return typeof event.body === "string" ? JSON.parse(event.body) : event.body;
}

exports.handler = metricScope((metrics) => async (event, context) => {
  metrics.setNamespace("ApplyBoard");
  metrics.putDimensions({ Service: "createApplication" });
  metrics.setProperty("RequestId", context.awsRequestId);

  const owner = getOwner(event);
  const body = parseBody(event);
  if (!owner || !body || !body.company || !body.roleTitle) {
    metrics.putMetric("Error", 1, Unit.Count);
    return response(400, {
      message: "company and roleTitle are required",
    });
  }

  const now = new Date().toISOString();
  const status = VALID_STATUSES.has(body.status) ? body.status : "SAVED";
  const priority = VALID_PRIORITIES.has(body.priority) ? body.priority : "P1";

  const item = {
    "cognito-username": owner,
    id: uuidv1(),
    company: String(body.company).trim(),
    roleTitle: String(body.roleTitle).trim(),
    status,
    priority,
    notes: body.notes ? String(body.notes).trim() : "",
    jobUrl: body.jobUrl ? String(body.jobUrl).trim() : "",
    createdAt: now,
    updatedAt: now,
  };

  try {
    await docClient
      .put({
        TableName: TABLE_NAME,
        Item: item,
        ConditionExpression: "attribute_not_exists(id)",
      })
      .promise();
    metrics.putMetric("Success", 1, Unit.Count);
    return response(201, { Item: item });
  } catch (err) {
    metrics.putMetric("Error", 1, Unit.Count);
    return response(400, { message: err.message });
  }
});
