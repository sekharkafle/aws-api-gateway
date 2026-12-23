# AWS API Gateway: Sync vs Stream Demo

A demonstration of migrating from synchronous API Gateway (29s timeout limit) to streaming API Gateway (15min support) with minimal code changes.

## Live Demo

🚀 **[View Live Demo](https://sekharkafle.github.io/aws-api-gateway/)**

## The Problem

AWS API Gateway has a **29-second hard timeout limit** for synchronous requests. This is problematic for:
- AI/ML inference operations
- Large data processing
- Complex aggregations
- Any long-running server-side operations

## The Solution

Use **API Gateway Response Streaming** to bypass the 29s limit and support operations up to **15 minutes**.

## Key Finding

**No heartbeats needed!** Once streaming is configured, the connection stays alive without sending periodic keep-alive events.

## Migration Summary

| Component | Changes Required |
|-----------|------------------|
| **Frontend (Angular)** | URL change only - same `HttpClient`, same `Observable<T>` |
| **Backend (Lambda)** | Wrap with `streamifyResponse()`, use `responseStream.write()` |
| **API Gateway** | Use `response-streaming-invocations` URI, set `responseTransferMode: STREAM` |

## Code Diff

### Lambda Handler

```typescript
// SYNC - Standard handler
export const getTodos = async (event): Promise<APIGatewayProxyResult> => {
  const todos = await fetchTodos();
  return { statusCode: 200, body: JSON.stringify(todos) };
};

// STREAM - Wrapped handler
export const getTodos = awslambda.streamifyResponse(
  async (event, responseStream): Promise<void> => {
    const todos = await fetchTodos();
    sendResponse(responseStream, 200, todos);
  }
);
```

### Angular Service

```typescript
// SYNC
private readonly baseUrl = 'https://xxx.execute-api.../prod';

// STREAM - Only URL changes!
private readonly baseUrl = 'https://xxx.execute-api.../prod/stream';

// Same code for both:
getAllTodos(): Observable<TodoList> {
  return this.http.get<TodoList>(this.baseUrl + '/todos');
}
```

### API Gateway CLI

```bash
# SYNC
--uri ".../2015-03-31/.../invocations"

# STREAM
--uri ".../2021-11-15/.../response-streaming-invocations"
--response-transfer-mode STREAM
--timeout-in-millis 120000
```

## Architecture

```
┌──────────────┐     ┌─────────────────┐     ┌──────────────┐
│   Angular    │────▶│  API Gateway    │────▶│    Lambda    │
│   Frontend   │     │  (Streaming)    │     │  (Stream)    │
└──────────────┘     └─────────────────┘     └──────────────┘
                            │                       │
                            │ responseTransferMode  │ streamifyResponse()
                            │ = STREAM              │
                            │                       ▼
                            │                 ┌──────────────┐
                            │                 │   DynamoDB   │
                            │                 └──────────────┘
                            ▼
                     Timeout: 29s → 15min
```

## Project Structure

```
todo-app/                    # Angular Frontend
├── src/app/
│   ├── app.component.ts     # Main component with mode toggle
│   ├── services/
│   │   └── todo.service.ts  # Unified sync/stream service
│   └── models/
│       └── todo.model.ts    # TypeScript interfaces

lambda/                      # AWS Lambda Backend
├── sync/
│   └── handlers.ts          # Standard Lambda handlers
├── streaming/
│   └── handlers.ts          # Streaming Lambda handlers
└── streaming-minimal/
    └── handlers.ts          # Minimal migration example
```

## Running Locally

```bash
cd todo-app
npm install
npm start
# Open http://localhost:4200
```

## Deployment

The app auto-deploys to GitHub Pages on push via GitHub Actions.

## Technologies

- **Frontend**: Angular 17, RxJS, TypeScript
- **Backend**: AWS Lambda (Node.js 18), DynamoDB
- **Infrastructure**: AWS API Gateway (REST API with streaming)
- **Deployment**: GitHub Actions, GitHub Pages

## License

MIT
