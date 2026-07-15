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

function isValidId(id) {
  return typeof id === "string" && /^[\w-]+$/.test(id);
}

exports.handler = metricScope((metrics) => async (event, context) => {
  metrics.setNamespace("ApplyBoard");
  metrics.putDimensions({ Service: "updateApplication" });
  metrics.setProperty("RequestId", context.awsRequestId);

  const owner = getOwner(event);
  const id = event.pathParameters && event.pathParameters.id;
  const body = parseBody(event);
  if (!owner || !isValidId(id) || !body) {
    metrics.putMetric("Error", 1, Unit.Count);
    return response(400, { message: "Invalid request" });
  }

  const names = { "#updatedAt": "updatedAt" };
  const values = { ":updatedAt": new Date().toISOString() };
  const parts = ["#updatedAt = :updatedAt"];

  if (body.company !== undefined) {
    names["#company"] = "company";
    values[":company"] = String(body.company).trim();
    parts.push("#company = :company");
  }
  if (body.roleTitle !== undefined) {
    names["#roleTitle"] = "roleTitle";
    values[":roleTitle"] = String(body.roleTitle).trim();
    parts.push("#roleTitle = :roleTitle");
  }
  if (body.notes !== undefined) {
    names["#notes"] = "notes";
    values[":notes"] = String(body.notes).trim();
    parts.push("#notes = :notes");
  }
  if (body.jobUrl !== undefined) {
    names["#jobUrl"] = "jobUrl";
    values[":jobUrl"] = String(body.jobUrl).trim();
    parts.push("#jobUrl = :jobUrl");
  }
  if (body.priority !== undefined) {
    if (!VALID_PRIORITIES.has(body.priority)) {
      return response(400, { message: "Invalid priority" });
    }
    names["#priority"] = "priority";
    values[":priority"] = body.priority;
    parts.push("#priority = :priority");
  }
  if (body.status !== undefined) {
    if (!VALID_STATUSES.has(body.status)) {
      return response(400, { message: "Invalid status" });
    }
    names["#status"] = "status";
    values[":status"] = body.status;
    parts.push("#status = :status");
  }

  try {
    const data = await docClient
      .update({
        TableName: TABLE_NAME,
        Key: { "cognito-username": owner, id },
        UpdateExpression: "SET " + parts.join(", "),
        ExpressionAttributeNames: names,
        ExpressionAttributeValues: values,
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
