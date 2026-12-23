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

// Types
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
  requestContext?: {
    http?: {
      method: string;
      path: string;
    };
  };
  pathParameters?: Record<string, string>;
  queryStringParameters?: Record<string, string>;
  body?: string;
  rawPath?: string;
}

// DynamoDB client
const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);
const TABLE_NAME = 'Todos';

// Delay duration for testing (45 seconds)
const DELAY_MS = 45000;
// Heartbeat interval (every 10 seconds to prevent timeout)
const HEARTBEAT_INTERVAL_MS = 10000;

// Helper: Sleep
const sleep = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

// Helper: Format Server-Sent Event
const sseEvent = (eventType: string, data: unknown): string => {
  return `event: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`;
};

// Declare global awslambda for TypeScript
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

// Helper: Long delay with heartbeats to keep connection alive
const delayWithHeartbeats = async (
  responseStream: Writable,
  totalMs: number,
  intervalMs: number
): Promise<void> => {
  const iterations = Math.ceil(totalMs / intervalMs);
  for (let i = 0; i < iterations; i++) {
    const remaining = totalMs - (i * intervalMs);
    const sleepTime = Math.min(intervalMs, remaining);
    await sleep(sleepTime);
    // Send heartbeat to keep connection alive
    responseStream.write(sseEvent('heartbeat', {
      elapsed: (i + 1) * intervalMs,
      remaining: Math.max(0, totalMs - ((i + 1) * intervalMs))
    }));
  }
};

// ============================================
// STREAM ALL TODOS - With 45s delay + heartbeats
// ============================================
export const streamAllTodos = awslambda.streamifyResponse(
  async (event: LambdaEvent, responseStream: Writable): Promise<void> => {
    const metadata = {
      statusCode: 200,
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    };

    responseStream = awslambda.HttpResponseStream.from(responseStream, metadata);

    try {
      const limit = parseInt(event.queryStringParameters?.limit ?? '100', 10);

      // Send start event IMMEDIATELY (before any delay)
      responseStream.write(sseEvent('start', {
        message: 'Starting 45-second delay test with heartbeats...',
        startTime: new Date().toISOString(),
        delayMs: DELAY_MS
      }));

      // 45 second delay WITH heartbeats every 10 seconds
      console.log('Starting 45 second delay with heartbeats...');
      await delayWithHeartbeats(responseStream, DELAY_MS, HEARTBEAT_INTERVAL_MS);
      console.log('45 second delay completed');

      // Fetch todos from DynamoDB
      const result = await docClient.send(new ScanCommand({
        TableName: TABLE_NAME,
        Limit: limit,
      }));

      const todos = result.Items as Todo[] || [];

      // Send final response
      responseStream.write(sseEvent('complete', {
        message: 'Delay test completed successfully!',
        endTime: new Date().toISOString(),
        delayMs: DELAY_MS,
        todos: todos,
        count: todos.length
      }));

      responseStream.end();
    } catch (error) {
      console.error('Error:', error);
      responseStream.write(sseEvent('error', {
        code: 'INTERNAL_ERROR',
        message: String(error)
      }));
      responseStream.end();
    }
  }
);

// ============================================
// STREAM CREATE TODO - With heartbeats
// ============================================
export const streamCreateTodo = awslambda.streamifyResponse(
  async (event: LambdaEvent, responseStream: Writable): Promise<void> => {
    const metadata = {
      statusCode: 200,
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    };

    responseStream = awslambda.HttpResponseStream.from(responseStream, metadata);

    try {
      const body: CreateTodoRequest = JSON.parse(event.body ?? '{}');

      if (!body.title) {
        responseStream.write(sseEvent('error', {
          code: 'VALIDATION_ERROR',
          message: 'Title is required'
        }));
        responseStream.end();
        return;
      }

      // Send start event IMMEDIATELY
      responseStream.write(sseEvent('start', {
        message: 'Starting todo creation with 45-second delay...',
        startTime: new Date().toISOString(),
        delayMs: DELAY_MS
      }));

      // 45 second delay with heartbeats
      await delayWithHeartbeats(responseStream, DELAY_MS, HEARTBEAT_INTERVAL_MS);

      // Create todo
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

      responseStream.write(sseEvent('complete', {
        message: 'Todo created after 45-second delay!',
        endTime: new Date().toISOString(),
        delayMs: DELAY_MS,
        todo
      }));

      responseStream.end();
    } catch (error) {
      console.error('Error:', error);
      responseStream.write(sseEvent('error', {
        code: 'INTERNAL_ERROR',
        message: String(error)
      }));
      responseStream.end();
    }
  }
);

// ============================================
// STREAM GET TODO - With heartbeats
// ============================================
export const streamGetTodo = awslambda.streamifyResponse(
  async (event: LambdaEvent, responseStream: Writable): Promise<void> => {
    const metadata = {
      statusCode: 200,
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    };

    responseStream = awslambda.HttpResponseStream.from(responseStream, metadata);

    try {
      const path = event.rawPath || '';
      const todoId = event.pathParameters?.todoId || event.queryStringParameters?.todoId || path.split('/').pop();

      if (!todoId) {
        responseStream.write(sseEvent('error', {
          code: 'VALIDATION_ERROR',
          message: 'todoId is required'
        }));
        responseStream.end();
        return;
      }

      // Send start IMMEDIATELY
      responseStream.write(sseEvent('start', {
        message: 'Starting todo fetch with 45-second delay...',
        todoId,
        startTime: new Date().toISOString(),
        delayMs: DELAY_MS
      }));

      // 45 second delay with heartbeats
      await delayWithHeartbeats(responseStream, DELAY_MS, HEARTBEAT_INTERVAL_MS);

      const result = await docClient.send(new GetCommand({
        TableName: TABLE_NAME,
        Key: { id: todoId },
      }));

      if (!result.Item) {
        responseStream.write(sseEvent('error', {
          code: 'NOT_FOUND',
          message: `Todo ${todoId} not found`
        }));
        responseStream.end();
        return;
      }

      responseStream.write(sseEvent('complete', {
        message: 'Todo fetched after 45-second delay!',
        endTime: new Date().toISOString(),
        delayMs: DELAY_MS,
        todo: result.Item
      }));

      responseStream.end();
    } catch (error) {
      console.error('Error:', error);
      responseStream.write(sseEvent('error', {
        code: 'INTERNAL_ERROR',
        message: String(error)
      }));
      responseStream.end();
    }
  }
);

// ============================================
// STREAM UPDATE TODO - With heartbeats
// ============================================
export const streamUpdateTodo = awslambda.streamifyResponse(
  async (event: LambdaEvent, responseStream: Writable): Promise<void> => {
    const metadata = {
      statusCode: 200,
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    };

    responseStream = awslambda.HttpResponseStream.from(responseStream, metadata);

    try {
      const path = event.rawPath || '';
      const todoId = event.pathParameters?.todoId || event.queryStringParameters?.todoId || path.split('/').pop();

      if (!todoId) {
        responseStream.write(sseEvent('error', {
          code: 'VALIDATION_ERROR',
          message: 'todoId is required'
        }));
        responseStream.end();
        return;
      }

      // Send start IMMEDIATELY
      responseStream.write(sseEvent('start', {
        message: 'Starting todo update with 45-second delay...',
        todoId,
        startTime: new Date().toISOString(),
        delayMs: DELAY_MS
      }));

      // 45 second delay with heartbeats
      await delayWithHeartbeats(responseStream, DELAY_MS, HEARTBEAT_INTERVAL_MS);

      const existing = await docClient.send(new GetCommand({
        TableName: TABLE_NAME,
        Key: { id: todoId },
      }));

      if (!existing.Item) {
        responseStream.write(sseEvent('error', {
          code: 'NOT_FOUND',
          message: `Todo ${todoId} not found`
        }));
        responseStream.end();
        return;
      }

      const body: UpdateTodoRequest = JSON.parse(event.body ?? '{}');
      const now = new Date().toISOString();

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

      const result = await docClient.send(new UpdateCommand({
        TableName: TABLE_NAME,
        Key: { id: todoId },
        UpdateExpression: 'SET ' + updateExpressions.join(', '),
        ExpressionAttributeNames: expressionAttributeNames,
        ExpressionAttributeValues: expressionAttributeValues,
        ReturnValues: 'ALL_NEW',
      }));

      responseStream.write(sseEvent('complete', {
        message: 'Todo updated after 45-second delay!',
        endTime: new Date().toISOString(),
        delayMs: DELAY_MS,
        todo: result.Attributes
      }));

      responseStream.end();
    } catch (error) {
      console.error('Error:', error);
      responseStream.write(sseEvent('error', {
        code: 'INTERNAL_ERROR',
        message: String(error)
      }));
      responseStream.end();
    }
  }
);
