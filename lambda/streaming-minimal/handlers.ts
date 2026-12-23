/**
 * MINIMAL MIGRATION: Sync → Stream
 *
 * Key changes from sync:
 * 1. Wrap handler with awslambda.streamifyResponse()
 * 2. Use responseStream.write() + responseStream.end() instead of return
 * 3. Use Lambda Function URL instead of API Gateway
 *
 * Response format is IDENTICAL to sync (JSON) - Angular needs NO changes
 * except pointing to the Function URL instead of API Gateway URL.
 */

import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  PutCommand,
  GetCommand,
  UpdateCommand,
  ScanCommand,
} from '@aws-sdk/lib-dynamodb';
import { v4 as uuidv4 } from 'uuid';
import { Writable } from 'stream';

// Types (same as sync)
interface Todo {
  id: string;
  title: string;
  description: string;
  completed: boolean;
  priority: 'low' | 'medium' | 'high';
  dueDate?: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

interface CreateTodoRequest {
  title: string;
  description?: string;
  priority?: 'low' | 'medium' | 'high';
  dueDate?: string;
  tags?: string[];
}

interface UpdateTodoRequest {
  title?: string;
  description?: string;
  completed?: boolean;
  priority?: 'low' | 'medium' | 'high';
  dueDate?: string;
  tags?: string[];
}

interface LambdaEvent {
  pathParameters?: Record<string, string>;
  queryStringParameters?: Record<string, string>;
  body?: string;
  rawPath?: string;
}

// DynamoDB client (same as sync)
const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);
const TABLE_NAME = 'Todos';

// Declare awslambda global
declare global {
  const awslambda: {
    streamifyResponse: (
      handler: (event: LambdaEvent, responseStream: Writable, context: unknown) => Promise<void>
    ) => (event: LambdaEvent, context: unknown) => Promise<void>;
    HttpResponseStream: {
      from: (stream: Writable, metadata: { statusCode: number; headers: Record<string, string> }) => Writable;
    };
  };
}

// ============================================
// HELPER: Send JSON response (mimics sync behavior)
// ============================================
const sendResponse = (
  responseStream: Writable,
  statusCode: number,
  body: unknown
): void => {
  const wrappedStream = awslambda.HttpResponseStream.from(responseStream, {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    },
  });
  wrappedStream.write(JSON.stringify(body));
  wrappedStream.end();
};

// ============================================
// GET /todos - MINIMAL CHANGE FROM SYNC
// ============================================
// SYNC VERSION:
//   export const getAllTodos = async (event): Promise<APIGatewayProxyResult> => {
//     ...
//     return response(200, { items, count, nextToken });
//   }
//
// STREAM VERSION (below): Just wrap with streamifyResponse and use sendResponse
// ============================================
export const getAllTodos = awslambda.streamifyResponse(
  async (event: LambdaEvent, responseStream: Writable): Promise<void> => {
    try {
      const limit = parseInt(event.queryStringParameters?.limit ?? '20', 10);

      // Same business logic as sync
      const result = await docClient.send(new ScanCommand({
        TableName: TABLE_NAME,
        Limit: limit,
      }));

      const todos = result.Items as Todo[] || [];

      // Instead of: return response(200, {...})
      sendResponse(responseStream, 200, {
        items: todos,
        count: todos.length,
        nextToken: result.LastEvaluatedKey ? JSON.stringify(result.LastEvaluatedKey) : null,
      });
    } catch (error) {
      console.error('Error:', error);
      sendResponse(responseStream, 500, { code: 'INTERNAL_ERROR', message: String(error) });
    }
  }
);

// ============================================
// POST /todos - MINIMAL CHANGE FROM SYNC
// ============================================
export const createTodo = awslambda.streamifyResponse(
  async (event: LambdaEvent, responseStream: Writable): Promise<void> => {
    try {
      const body: CreateTodoRequest = JSON.parse(event.body ?? '{}');

      if (!body.title) {
        sendResponse(responseStream, 400, { code: 'VALIDATION_ERROR', message: 'Title is required' });
        return;
      }

      // Same business logic as sync
      const todoId = uuidv4();
      const now = new Date().toISOString();

      const todo: Todo = {
        id: todoId,
        title: body.title,
        description: body.description ?? '',
        completed: false,
        priority: body.priority ?? 'medium',
        dueDate: body.dueDate,
        tags: body.tags ?? [],
        createdAt: now,
        updatedAt: now,
      };

      await docClient.send(new PutCommand({
        TableName: TABLE_NAME,
        Item: todo,
      }));

      sendResponse(responseStream, 201, todo);
    } catch (error) {
      if (error instanceof SyntaxError) {
        sendResponse(responseStream, 400, { code: 'INVALID_JSON', message: 'Invalid JSON body' });
        return;
      }
      console.error('Error:', error);
      sendResponse(responseStream, 500, { code: 'INTERNAL_ERROR', message: String(error) });
    }
  }
);

// ============================================
// GET /todos/{todoId} - MINIMAL CHANGE FROM SYNC
// ============================================
export const getTodo = awslambda.streamifyResponse(
  async (event: LambdaEvent, responseStream: Writable): Promise<void> => {
    try {
      const todoId = event.pathParameters?.todoId || event.queryStringParameters?.todoId;

      if (!todoId) {
        sendResponse(responseStream, 400, { code: 'VALIDATION_ERROR', message: 'todoId is required' });
        return;
      }

      // Same business logic as sync
      const result = await docClient.send(new GetCommand({
        TableName: TABLE_NAME,
        Key: { id: todoId },
      }));

      if (!result.Item) {
        sendResponse(responseStream, 404, { code: 'NOT_FOUND', message: `Todo ${todoId} not found` });
        return;
      }

      sendResponse(responseStream, 200, result.Item);
    } catch (error) {
      console.error('Error:', error);
      sendResponse(responseStream, 500, { code: 'INTERNAL_ERROR', message: String(error) });
    }
  }
);

// ============================================
// PUT /todos/{todoId} - MINIMAL CHANGE FROM SYNC
// ============================================
export const updateTodo = awslambda.streamifyResponse(
  async (event: LambdaEvent, responseStream: Writable): Promise<void> => {
    try {
      const todoId = event.pathParameters?.todoId || event.queryStringParameters?.todoId;

      if (!todoId) {
        sendResponse(responseStream, 400, { code: 'VALIDATION_ERROR', message: 'todoId is required' });
        return;
      }

      // Same business logic as sync
      const existing = await docClient.send(new GetCommand({
        TableName: TABLE_NAME,
        Key: { id: todoId },
      }));

      if (!existing.Item) {
        sendResponse(responseStream, 404, { code: 'NOT_FOUND', message: `Todo ${todoId} not found` });
        return;
      }

      const body: UpdateTodoRequest = JSON.parse(event.body ?? '{}');
      const now = new Date().toISOString();

      // Build update expression (same as sync)
      const updateExpressions: string[] = ['#updatedAt = :updatedAt'];
      const expressionAttributeNames: Record<string, string> = { '#updatedAt': 'updatedAt' };
      const expressionAttributeValues: Record<string, unknown> = { ':updatedAt': now };

      if (body.title !== undefined) {
        updateExpressions.push('#title = :title');
        expressionAttributeNames['#title'] = 'title';
        expressionAttributeValues[':title'] = body.title;
      }
      if (body.description !== undefined) {
        updateExpressions.push('#description = :description');
        expressionAttributeNames['#description'] = 'description';
        expressionAttributeValues[':description'] = body.description;
      }
      if (body.completed !== undefined) {
        updateExpressions.push('#completed = :completed');
        expressionAttributeNames['#completed'] = 'completed';
        expressionAttributeValues[':completed'] = body.completed;
      }
      if (body.priority !== undefined) {
        updateExpressions.push('#priority = :priority');
        expressionAttributeNames['#priority'] = 'priority';
        expressionAttributeValues[':priority'] = body.priority;
      }
      if (body.dueDate !== undefined) {
        updateExpressions.push('#dueDate = :dueDate');
        expressionAttributeNames['#dueDate'] = 'dueDate';
        expressionAttributeValues[':dueDate'] = body.dueDate;
      }
      if (body.tags !== undefined) {
        updateExpressions.push('#tags = :tags');
        expressionAttributeNames['#tags'] = 'tags';
        expressionAttributeValues[':tags'] = body.tags;
      }

      const result = await docClient.send(new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { id: todoId },
        UpdateExpression: 'SET ' + updateExpressions.join(', '),
        ExpressionAttributeNames: expressionAttributeNames,
        ExpressionAttributeValues: expressionAttributeValues,
        ReturnValues: 'ALL_NEW',
      }));

      sendResponse(responseStream, 200, result.Attributes);
    } catch (error) {
      if (error instanceof SyntaxError) {
        sendResponse(responseStream, 400, { code: 'INVALID_JSON', message: 'Invalid JSON body' });
        return;
      }
      console.error('Error:', error);
      sendResponse(responseStream, 500, { code: 'INTERNAL_ERROR', message: String(error) });
    }
  }
);
