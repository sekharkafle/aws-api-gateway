#!/bin/bash
# Import Todo API to AWS API Gateway
# Usage: ./import-api.sh [region] [account-id]

set -e

# Configuration - set these or pass as arguments
REGION="${1:-${AWS_REGION:-us-east-1}}"
ACCOUNT_ID="${2:-${AWS_ACCOUNT_ID:-$(aws sts get-caller-identity --query Account --output text 2>/dev/null)}}"

if [ -z "$ACCOUNT_ID" ]; then
  echo "Error: Could not determine AWS Account ID"
  echo "Usage: ./import-api.sh <region> <account-id>"
  echo "   or: export AWS_ACCOUNT_ID=123456789012 && ./import-api.sh"
  exit 1
fi

echo "Importing API Gateway..."
echo "  Region:     $REGION"
echo "  Account ID: $ACCOUNT_ID"

# Create resolved spec
export REGION ACCOUNT_ID
envsubst < openapi-todo-api-import.yaml > /tmp/openapi-resolved.yaml

# Import to API Gateway
API_ID=$(aws apigateway import-rest-api \
  --region "$REGION" \
  --body file:///tmp/openapi-resolved.yaml \
  --fail-on-warnings \
  --query 'id' \
  --output text)

echo ""
echo "API Gateway created successfully!"
echo "  API ID: $API_ID"
echo "  Console: https://${REGION}.console.aws.amazon.com/apigateway/main/apis/${API_ID}/resources?region=${REGION}"
echo ""
echo "Next steps:"
echo "  1. Create Lambda functions (see lambda/ directory)"
echo "  2. Grant API Gateway permission to invoke Lambdas:"
echo "     aws lambda add-permission --function-name <FunctionName> \\"
echo "       --statement-id apigateway --action lambda:InvokeFunction \\"
echo "       --principal apigateway.amazonaws.com \\"
echo "       --source-arn arn:aws:execute-api:${REGION}:${ACCOUNT_ID}:${API_ID}/*"
echo "  3. Deploy to a stage:"
echo "     aws apigateway create-deployment --rest-api-id ${API_ID} --stage-name prod"
