import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import {
  DynamoDBDocumentClient,
  PutCommand,
  GetCommand,
  UpdateCommand,
  ScanCommand,
} from '@aws-sdk/lib-dynamodb';
import { v4 as uuidv4 } from 'uuid';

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

// DynamoDB client
const client = new DynamoDBClient({});
const docClient = DynamoDBDocumentClient.from(client);
const TABLE_NAME = 'Todos';

// Helper functions
const response = (statusCode: number, body: unknown): APIGatewayProxyResult => ({
  statusCode,
  headers: {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
  },
  body: JSON.stringify(body),
});

// GET /todos - Get all todo items
export const getAllTodos = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    const limit = parseInt(event.queryStringParameters?.limit ?? '20', 10);

    const result = await docClient.send(new ScanCommand({
      TableName: TABLE_NAME,
      Limit: limit,
    }));

    const todos = result.Items as Todo[] || [];

    return response(200, {
      items: todos,
      count: todos.length,
      nextToken: result.LastEvaluatedKey ? JSON.stringify(result.LastEvaluatedKey) : null,
    });
  } catch (error) {
    console.error('Error:', error);
    return response(500, { code: 'INTERNAL_ERROR', message: String(error) });
  }
};

// POST /todos - Create a new todo item
export const createTodo = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    const body: CreateTodoRequest = JSON.parse(event.body ?? '{}');

    if (!body.title) {
      return response(400, { code: 'VALIDATION_ERROR', message: 'Title is required' });
    }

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

    return response(201, todo);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return response(400, { code: 'INVALID_JSON', message: 'Invalid JSON body' });
    }
    console.error('Error:', error);
    return response(500, { code: 'INTERNAL_ERROR', message: String(error) });
  }
};

// GET /todos/{todoId} - Get a specific todo item
export const getTodo = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    const todoId = event.pathParameters?.todoId;

    if (!todoId) {
      return response(400, { code: 'VALIDATION_ERROR', message: 'todoId is required' });
    }

    const result = await docClient.send(new GetCommand({
      TableName: TABLE_NAME,
      Key: { id: todoId },
    }));

    if (!result.Item) {
      return response(404, { code: 'NOT_FOUND', message: `Todo ${todoId} not found` });
    }

    return response(200, result.Item);
  } catch (error) {
    console.error('Error:', error);
    return response(500, { code: 'INTERNAL_ERROR', message: String(error) });
  }
};

// PUT /todos/{todoId} - Update a specific todo item
export const updateTodo = async (event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  try {
    const todoId = event.pathParameters?.todoId;

    if (!todoId) {
      return response(400, { code: 'VALIDATION_ERROR', message: 'todoId is required' });
    }

    // Check if todo exists
    const existing = await docClient.send(new GetCommand({
      TableName: TABLE_NAME,
      Key: { id: todoId },
    }));

    if (!existing.Item) {
      return response(404, { code: 'NOT_FOUND', message: `Todo ${todoId} not found` });
    }

    const body: UpdateTodoRequest = JSON.parse(event.body ?? '{}');
    const now = new Date().toISOString();

    // Build update expression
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

    return response(200, result.Attributes);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return response(400, { code: 'INVALID_JSON', message: 'Invalid JSON body' });
    }
    console.error('Error:', error);
    return response(500, { code: 'INTERNAL_ERROR', message: String(error) });
  }
};
