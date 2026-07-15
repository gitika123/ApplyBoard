// Fill these from stack outputs after `sam deploy`:
// aws cloudformation describe-stacks --stack-name <STACK> --query "Stacks[0].Outputs"

const config = {
  aws_user_pools_web_client_id: "AWS_USER_POOLS_WEB_CLIENT_ID",
  api_base_url: "API_BASE_URL",
  cognito_hosted_domain: "COGNITO_HOSTED_DOMAIN",
  redirect_url: "REDIRECT_URL"
};

export default config;
