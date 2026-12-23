import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TodoService } from './services/todo.service';
import { Todo, TodoList, CreateTodoRequest } from './models/todo.model';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="container">
      <header style="text-align: center; margin-bottom: 30px;">
        <h1>Todo App</h1>
        <p style="color: #666;">Sync vs Stream API - Identical Code, Different Timeout Limits</p>
      </header>

      <!-- Mode Toggle -->
      <div class="card" style="text-align: center;">
        <label style="margin-right: 20px;">
          <input type="radio" name="mode" value="sync" [(ngModel)]="mode" />
          Sync Mode (fast, &lt;29s operations)
        </label>
        <label>
          <input type="radio" name="mode" value="stream" [(ngModel)]="mode" />
          Stream Mode (long operations, &gt;29s supported)
        </label>
      </div>

      <!-- Create Todo Form -->
      <div class="card">
        <h2 style="margin-bottom: 15px;">Create New Todo</h2>
        <div style="display: flex; gap: 10px; flex-wrap: wrap;">
          <input
            [(ngModel)]="newTodo.title"
            placeholder="Todo title..."
            style="flex: 2; min-width: 200px;"
          />
          <select [(ngModel)]="newTodo.priority" style="flex: 1; min-width: 120px;">
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High</option>
          </select>
          <button class="btn btn-primary" (click)="createTodo()" [disabled]="loading">
            {{ loading ? 'Creating...' : 'Create Todo' }}
          </button>
        </div>
      </div>

      <!-- Todo List -->
      <div class="card">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px;">
          <h2>Todos</h2>
          <div>
            <span *ngIf="responseTime" style="color: #666; font-size: 13px; margin-right: 15px;">
              Response: {{ responseTime }}ms
            </span>
            <button class="btn btn-primary" (click)="loadTodos()" [disabled]="loading">
              {{ loading ? 'Loading...' : 'Refresh' }}
            </button>
          </div>
        </div>

        <div *ngIf="todos.length === 0 && !loading" style="color: #999; text-align: center; padding: 20px;">
          No todos. Create one above or click Refresh.
        </div>

        <div *ngFor="let todo of todos" style="padding: 12px; border-bottom: 1px solid #eee;">
          <div style="display: flex; justify-content: space-between; align-items: start;">
            <div>
              <strong [style.text-decoration]="todo.completed ? 'line-through' : 'none'">
                {{ todo.title }}
              </strong>
              <span class="badge" [ngClass]="{
                'badge-high': todo.priority === 'high',
                'badge-medium': todo.priority === 'medium',
                'badge-low': todo.priority === 'low'
              }" style="margin-left: 8px;">
                {{ todo.priority }}
              </span>
            </div>
            <button
              class="btn btn-secondary"
              style="padding: 4px 8px; font-size: 12px;"
              (click)="toggleComplete(todo)"
              [disabled]="loading"
            >
              {{ todo.completed ? 'Undo' : 'Done' }}
            </button>
          </div>
          <div style="font-size: 12px; color: #999; margin-top: 4px;">
            ID: {{ todo.id.substring(0, 8) }}...
          </div>
        </div>
      </div>

      <!-- Complete Code Diff Documentation -->
      <div class="card">
        <h2 style="margin-bottom: 10px;">Complete Migration Guide: Sync → Stream</h2>
        <p style="color: #666; margin-bottom: 20px;">All code changes required to migrate from 29s timeout to 15min support</p>

        <!-- SECTION 1: Lambda Handler -->
        <h3 style="color: #dc2626; margin: 25px 0 15px 0; border-bottom: 2px solid #dc2626; padding-bottom: 5px;">
          1. Lambda Handler (handlers.ts)
        </h3>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; font-family: monospace; font-size: 11px;">
          <div>
            <div style="background: #3b82f6; color: white; padding: 8px 12px; border-radius: 6px 6px 0 0; font-weight: 600;">SYNC</div>
            <pre style="background: #1e293b; color: #e2e8f0; padding: 12px; border-radius: 0 0 6px 6px; overflow-x: auto; line-height: 1.4; margin: 0;">
<span style="color: #94a3b8;">// Return type</span>
<span style="color: #fbbf24;">Promise&lt;APIGatewayProxyResult&gt;</span>

<span style="color: #94a3b8;">// Handler signature</span>
export const getTodos = async (
  event: APIGatewayProxyEvent
): Promise&lt;APIGatewayProxyResult&gt; =&gt; &#123;

  <span style="color: #94a3b8;">// Business logic</span>
  const todos = await db.scan();

  <span style="color: #94a3b8;">// Response</span>
  <span style="color: #4ade80;">return &#123;
    statusCode: 200,
    headers: &#123; 'Content-Type': 'application/json' &#125;,
    body: JSON.stringify(&#123; items: todos &#125;)
  &#125;;</span>
&#125;;</pre>
          </div>
          <div>
            <div style="background: #10b981; color: white; padding: 8px 12px; border-radius: 6px 6px 0 0; font-weight: 600;">STREAM</div>
            <pre style="background: #1e293b; color: #e2e8f0; padding: 12px; border-radius: 0 0 6px 6px; overflow-x: auto; line-height: 1.4; margin: 0;">
<span style="color: #94a3b8;">// Return type</span>
<span style="color: #fbbf24;">Promise&lt;void&gt;</span>

<span style="color: #94a3b8;">// Handler signature - wrapped</span>
export const getTodos = <span style="color: #f472b6;">awslambda.streamifyResponse(</span>
  async (event, <span style="color: #f472b6;">responseStream</span>): Promise&lt;void&gt; =&gt; &#123;

  <span style="color: #94a3b8;">// Business logic (unchanged)</span>
  const todos = await db.scan();

  <span style="color: #94a3b8;">// Response - use stream</span>
  <span style="color: #f472b6;">const stream = awslambda.HttpResponseStream.from(
    responseStream,
    &#123; statusCode: 200, headers: &#123;...&#125; &#125;
  );
  stream.write(JSON.stringify(&#123; items: todos &#125;));
  stream.end();</span>
&#125;<span style="color: #f472b6;">)</span>;</pre>
          </div>
        </div>

        <!-- SECTION 2: Helper Function -->
        <h3 style="color: #dc2626; margin: 25px 0 15px 0; border-bottom: 2px solid #dc2626; padding-bottom: 5px;">
          2. Response Helper (add to streaming handler)
        </h3>
        <pre style="background: #1e293b; color: #e2e8f0; padding: 12px; border-radius: 6px; overflow-x: auto; line-height: 1.4; font-family: monospace; font-size: 11px;">
<span style="color: #f472b6;">// Add this helper to simplify streaming responses</span>
const sendResponse = (responseStream: Writable, statusCode: number, body: unknown): void =&gt; &#123;
  const stream = awslambda.HttpResponseStream.from(responseStream, &#123;
    statusCode,
    headers: &#123;
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    &#125;,
  &#125;);
  stream.write(JSON.stringify(body));
  stream.end();
&#125;;

<span style="color: #94a3b8;">// Usage: sendResponse(responseStream, 200, &#123; items: todos &#125;);</span></pre>

        <!-- SECTION 3: TypeScript Types -->
        <h3 style="color: #dc2626; margin: 25px 0 15px 0; border-bottom: 2px solid #dc2626; padding-bottom: 5px;">
          3. TypeScript Declarations (add to streaming handler)
        </h3>
        <pre style="background: #1e293b; color: #e2e8f0; padding: 12px; border-radius: 6px; overflow-x: auto; line-height: 1.4; font-family: monospace; font-size: 11px;">
<span style="color: #f472b6;">import &#123; Writable &#125; from 'stream';</span>

<span style="color: #94a3b8;">// Declare AWS Lambda streaming globals</span>
<span style="color: #f472b6;">declare global &#123;
  const awslambda: &#123;
    streamifyResponse: (
      handler: (event: any, responseStream: Writable, context: any) =&gt; Promise&lt;void&gt;
    ) =&gt; (event: any, context: any) =&gt; Promise&lt;void&gt;;
    HttpResponseStream: &#123;
      from: (stream: Writable, metadata: &#123; statusCode: number; headers: Record&lt;string, string&gt; &#125;) =&gt; Writable;
    &#125;;
  &#125;;
&#125;</span></pre>

        <!-- SECTION 4: API Gateway CLI -->
        <h3 style="color: #dc2626; margin: 25px 0 15px 0; border-bottom: 2px solid #dc2626; padding-bottom: 5px;">
          4. API Gateway Integration (AWS CLI)
        </h3>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; font-family: monospace; font-size: 11px;">
          <div>
            <div style="background: #3b82f6; color: white; padding: 8px 12px; border-radius: 6px 6px 0 0; font-weight: 600;">SYNC</div>
            <pre style="background: #1e293b; color: #e2e8f0; padding: 12px; border-radius: 0 0 6px 6px; overflow-x: auto; line-height: 1.4; margin: 0;">
aws apigateway put-integration \
  --rest-api-id $API_ID \
  --resource-id $RES_ID \
  --http-method GET \
  --type AWS_PROXY \
  --integration-http-method POST \
  --uri "arn:aws:apigateway:$REGION
    :lambda:path/<span style="color: #4ade80;">2015-03-31</span>/functions/
    $LAMBDA_ARN/<span style="color: #4ade80;">invocations</span>"</pre>
          </div>
          <div>
            <div style="background: #10b981; color: white; padding: 8px 12px; border-radius: 6px 6px 0 0; font-weight: 600;">STREAM</div>
            <pre style="background: #1e293b; color: #e2e8f0; padding: 12px; border-radius: 0 0 6px 6px; overflow-x: auto; line-height: 1.4; margin: 0;">
aws apigateway put-integration \
  --rest-api-id $API_ID \
  --resource-id $RES_ID \
  --http-method GET \
  --type AWS_PROXY \
  --integration-http-method POST \
  --uri "arn:aws:apigateway:$REGION
    :lambda:path/<span style="color: #f472b6;">2021-11-15</span>/functions/
    $LAMBDA_ARN/<span style="color: #f472b6;">response-streaming-invocations</span>" \
  <span style="color: #f472b6;">--response-transfer-mode STREAM</span> \
  --timeout-in-millis 120000</pre>
          </div>
        </div>

        <!-- SECTION 5: Angular Service -->
        <h3 style="color: #dc2626; margin: 25px 0 15px 0; border-bottom: 2px solid #dc2626; padding-bottom: 5px;">
          5. Angular Service (todo.service.ts)
        </h3>
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 15px; font-family: monospace; font-size: 11px;">
          <div>
            <div style="background: #3b82f6; color: white; padding: 8px 12px; border-radius: 6px 6px 0 0; font-weight: 600;">SYNC</div>
            <pre style="background: #1e293b; color: #e2e8f0; padding: 12px; border-radius: 0 0 6px 6px; overflow-x: auto; line-height: 1.4; margin: 0;">
&#64;Injectable(&#123; providedIn: 'root' &#125;)
export class TodoService &#123;
  private readonly baseUrl =
    '<span style="color: #4ade80;">https://xxx.execute-api.../prod</span>';

  constructor(private http: HttpClient) &#123;&#125;

  getAllTodos(): Observable&lt;TodoList&gt; &#123;
    return this.http.get&lt;TodoList&gt;(
      this.baseUrl + '/<span style="color: #4ade80;">todos</span>'
    );
  &#125;

  createTodo(todo): Observable&lt;Todo&gt; &#123;
    return this.http.post&lt;Todo&gt;(
      this.baseUrl + '/<span style="color: #4ade80;">todos</span>', todo
    );
  &#125;
&#125;</pre>
          </div>
          <div>
            <div style="background: #10b981; color: white; padding: 8px 12px; border-radius: 6px 6px 0 0; font-weight: 600;">STREAM</div>
            <pre style="background: #1e293b; color: #e2e8f0; padding: 12px; border-radius: 0 0 6px 6px; overflow-x: auto; line-height: 1.4; margin: 0;">
&#64;Injectable(&#123; providedIn: 'root' &#125;)
export class TodoService &#123;
  private readonly baseUrl =
    '<span style="color: #f472b6;">https://xxx.execute-api.../prod/stream</span>';

  constructor(private http: HttpClient) &#123;&#125;

  getAllTodos(): Observable&lt;TodoList&gt; &#123;
    return this.http.get&lt;TodoList&gt;(
      this.baseUrl + '/<span style="color: #f472b6;">todos</span>'
    );
  &#125;

  createTodo(todo): Observable&lt;Todo&gt; &#123;
    return this.http.post&lt;Todo&gt;(
      this.baseUrl + '/<span style="color: #f472b6;">todos</span>', todo
    );
  &#125;
&#125;</pre>
          </div>
        </div>
        <div style="background: #d1fae5; border-left: 4px solid #10b981; padding: 12px; margin-top: 15px; border-radius: 0 6px 6px 0;">
          <strong style="color: #065f46;">Frontend: NO CODE CHANGES!</strong>
          <span style="color: #064e3b;"> Only the URL path changes. Same HttpClient, same Observable, same types.</span>
        </div>

        <!-- SECTION 6: Lambda Permissions -->
        <h3 style="color: #dc2626; margin: 25px 0 15px 0; border-bottom: 2px solid #dc2626; padding-bottom: 5px;">
          6. Lambda Permissions (if using Function URLs)
        </h3>
        <pre style="background: #1e293b; color: #e2e8f0; padding: 12px; border-radius: 6px; overflow-x: auto; line-height: 1.4; font-family: monospace; font-size: 11px;">
<span style="color: #94a3b8;"># Allow API Gateway to invoke streaming Lambda</span>
aws lambda add-permission \
  --function-name StreamTodosFunction \
  --statement-id apigateway-stream \
  --action lambda:InvokeFunction \
  --principal apigateway.amazonaws.com \
  --source-arn "arn:aws:execute-api:$REGION:$ACCOUNT:$API_ID/*"</pre>
      </div>

      <!-- Summary -->
      <div class="card" style="background: linear-gradient(135deg, #1e293b 0%, #334155 100%); color: white;">
        <h2 style="margin-bottom: 20px; text-align: center;">Migration Checklist</h2>
        <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 15px;">
          <div style="background: rgba(255,255,255,0.05); padding: 15px; border-radius: 8px;">
            <div style="color: #f472b6; font-weight: 600; margin-bottom: 10px;">Backend Changes</div>
            <div style="font-size: 13px; line-height: 1.8;">
              ✅ Add <code style="background: rgba(244,114,182,0.2); padding: 2px 6px; border-radius: 4px;">awslambda</code> type declarations<br>
              ✅ Add <code style="background: rgba(244,114,182,0.2); padding: 2px 6px; border-radius: 4px;">sendResponse</code> helper<br>
              ✅ Wrap handler with <code style="background: rgba(244,114,182,0.2); padding: 2px 6px; border-radius: 4px;">streamifyResponse()</code><br>
              ✅ Change return type to <code style="background: rgba(244,114,182,0.2); padding: 2px 6px; border-radius: 4px;">Promise&lt;void&gt;</code><br>
              ✅ Replace <code style="background: rgba(244,114,182,0.2); padding: 2px 6px; border-radius: 4px;">return</code> with <code style="background: rgba(244,114,182,0.2); padding: 2px 6px; border-radius: 4px;">sendResponse()</code>
            </div>
          </div>
          <div style="background: rgba(255,255,255,0.05); padding: 15px; border-radius: 8px;">
            <div style="color: #4ade80; font-weight: 600; margin-bottom: 10px;">API Gateway Changes</div>
            <div style="font-size: 13px; line-height: 1.8;">
              ✅ URI path: <code style="background: rgba(74,222,128,0.2); padding: 2px 6px; border-radius: 4px;">2021-11-15</code> (not 2015-03-31)<br>
              ✅ URI suffix: <code style="background: rgba(74,222,128,0.2); padding: 2px 6px; border-radius: 4px;">response-streaming-invocations</code><br>
              ✅ Add: <code style="background: rgba(74,222,128,0.2); padding: 2px 6px; border-radius: 4px;">--response-transfer-mode STREAM</code><br>
              ✅ Set: <code style="background: rgba(74,222,128,0.2); padding: 2px 6px; border-radius: 4px;">--timeout-in-millis 120000</code><br>
              ✅ Deploy API to stage
            </div>
          </div>
          <div style="background: rgba(255,255,255,0.05); padding: 15px; border-radius: 8px;">
            <div style="color: #60a5fa; font-weight: 600; margin-bottom: 10px;">Frontend Changes</div>
            <div style="font-size: 13px; line-height: 1.8;">
              ✅ Update API base URL to include <code style="background: rgba(96,165,250,0.2); padding: 2px 6px; border-radius: 4px;">/stream</code><br>
              ⬜ No HttpClient changes needed<br>
              ⬜ No Observable changes needed<br>
              ⬜ No type changes needed<br>
              ⬜ No component changes needed
            </div>
          </div>
          <div style="background: rgba(255,255,255,0.05); padding: 15px; border-radius: 8px;">
            <div style="color: #fbbf24; font-weight: 600; margin-bottom: 10px;">Result</div>
            <div style="font-size: 13px; line-height: 1.8;">
              ⏱️ Timeout: <span style="text-decoration: line-through; opacity: 0.5;">29 seconds</span> → <strong>15 minutes</strong><br>
              📦 Response: Same JSON format<br>
              🔄 Client code: Identical usage<br>
              🚀 No breaking changes
            </div>
          </div>
        </div>
      </div>
    </div>
  `
})
export class AppComponent {
  mode: 'sync' | 'stream' = 'sync';
  todos: Todo[] = [];
  loading = false;
  responseTime: number | null = null;

  newTodo: CreateTodoRequest = {
    title: '',
    priority: 'medium'
  };

  constructor(private todoService: TodoService) {
    this.loadTodos();
  }

  loadTodos(): void {
    this.loading = true;
    this.responseTime = null;
    const startTime = Date.now();

    // IDENTICAL CODE - just different method name
    const request$ = this.mode === 'sync'
      ? this.todoService.getAllTodos()
      : this.todoService.streamGetAllTodos();

    request$.subscribe({
      next: (result: TodoList) => {
        this.todos = result.items;
        this.responseTime = Date.now() - startTime;
        this.loading = false;
      },
      error: (error) => {
        console.error('Error:', error);
        this.loading = false;
      }
    });
  }

  createTodo(): void {
    if (!this.newTodo.title.trim()) return;

    this.loading = true;

    // IDENTICAL CODE - just different method name
    const request$ = this.mode === 'sync'
      ? this.todoService.createTodo(this.newTodo)
      : this.todoService.streamCreateTodo(this.newTodo);

    request$.subscribe({
      next: (todo: Todo) => {
        this.todos.unshift(todo);
        this.newTodo.title = '';
        this.loading = false;
      },
      error: (error) => {
        console.error('Error:', error);
        this.loading = false;
      }
    });
  }

  toggleComplete(todo: Todo): void {
    this.loading = true;

    // IDENTICAL CODE - just different method name
    const request$ = this.mode === 'sync'
      ? this.todoService.updateTodo(todo.id, { completed: !todo.completed })
      : this.todoService.streamUpdateTodo(todo.id, { completed: !todo.completed });

    request$.subscribe({
      next: (updated: Todo) => {
        const index = this.todos.findIndex(t => t.id === todo.id);
        if (index !== -1) {
          this.todos[index] = updated;
        }
        this.loading = false;
      },
      error: (error) => {
        console.error('Error:', error);
        this.loading = false;
      }
    });
  }
}
