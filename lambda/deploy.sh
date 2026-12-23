#!/bin/bash
# Deploy Lambda functions for Todo API
set -e

REGION="${AWS_REGION:-us-east-1}"
ROLE_ARN="${LAMBDA_ROLE_ARN:-}"

if [ -z "$ROLE_ARN" ]; then
  echo "Error: LAMBDA_ROLE_ARN environment variable is required"
  echo "Usage: LAMBDA_ROLE_ARN=arn:aws:iam::ACCOUNT:role/YourRole ./deploy.sh"
  exit 1
fi

echo "Building..."
npm run package

echo ""
echo "Deploying sync functions..."

# Sync functions
for FUNC in GetAllTodosFunction CreateTodoFunction GetTodoFunction UpdateTodoFunction; do
  HANDLER="handlers.$(echo $FUNC | sed 's/Function$//' | sed 's/\([A-Z]\)/_\L\1/g' | sed 's/^_//')"
  # Convert to camelCase handler name
  case $FUNC in
    GetAllTodosFunction) HANDLER="handlers.getAllTodos" ;;
    CreateTodoFunction) HANDLER="handlers.createTodo" ;;
    GetTodoFunction) HANDLER="handlers.getTodo" ;;
    UpdateTodoFunction) HANDLER="handlers.updateTodo" ;;
  esac

  echo "  Deploying $FUNC..."

  # Check if function exists
  if aws lambda get-function --function-name $FUNC --region $REGION 2>/dev/null; then
    # Update existing function
    aws lambda update-function-code \
      --function-name $FUNC \
      --zip-file fileb://dist/sync.zip \
      --region $REGION > /dev/null
  else
    # Create new function
    aws lambda create-function \
      --function-name $FUNC \
      --runtime nodejs18.x \
      --handler $HANDLER \
      --role $ROLE_ARN \
      --zip-file fileb://dist/sync.zip \
      --timeout 30 \
      --memory-size 256 \
      --region $REGION > /dev/null
  fi
done

echo ""
echo "Deploying streaming functions..."

# Streaming functions
for FUNC in StreamAllTodosFunction StreamCreateTodoFunction StreamGetTodoFunction StreamUpdateTodoFunction; do
  case $FUNC in
    StreamAllTodosFunction) HANDLER="handlers.streamAllTodos" ;;
    StreamCreateTodoFunction) HANDLER="handlers.streamCreateTodo" ;;
    StreamGetTodoFunction) HANDLER="handlers.streamGetTodo" ;;
    StreamUpdateTodoFunction) HANDLER="handlers.streamUpdateTodo" ;;
  esac

  echo "  Deploying $FUNC..."

  if aws lambda get-function --function-name $FUNC --region $REGION 2>/dev/null; then
    aws lambda update-function-code \
      --function-name $FUNC \
      --zip-file fileb://dist/streaming.zip \
      --region $REGION > /dev/null
  else
    aws lambda create-function \
      --function-name $FUNC \
      --runtime nodejs18.x \
      --handler $HANDLER \
      --role $ROLE_ARN \
      --zip-file fileb://dist/streaming.zip \
      --timeout 30 \
      --memory-size 256 \
      --region $REGION > /dev/null

    # Enable Function URL with streaming for streaming functions
    aws lambda create-function-url-config \
      --function-name $FUNC \
      --auth-type NONE \
      --invoke-mode RESPONSE_STREAM \
      --region $REGION 2>/dev/null || true
  fi
done

echo ""
echo "Done! Functions deployed."
echo ""
echo "Next: Grant API Gateway permission to invoke these functions:"
echo "  aws lambda add-permission --function-name <FunctionName> \\"
echo "    --statement-id apigateway --action lambda:InvokeFunction \\"
echo "    --principal apigateway.amazonaws.com"
