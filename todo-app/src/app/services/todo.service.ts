import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Todo, TodoList, CreateTodoRequest, UpdateTodoRequest } from '../models/todo.model';

/**
 * Unified Todo Service
 *
 * Both sync and stream methods use standard HttpClient.
 * The ONLY difference is the URL - stream endpoints support longer operations.
 *
 * Migration: Just change the base URL, no other code changes needed!
 */
@Injectable({
  providedIn: 'root'
})
export class TodoService {
  private readonly syncUrl = 'https://xty81vwcc4.execute-api.us-east-1.amazonaws.com/prod';
  private readonly streamUrl = 'https://xty81vwcc4.execute-api.us-east-1.amazonaws.com/prod/stream';

  constructor(private http: HttpClient) {}

  // ============================================
  // SYNC METHODS (Standard HTTP - <29s operations)
  // ============================================

  getAllTodos(limit = 20): Observable<TodoList> {
    return this.http.get<TodoList>(`${this.syncUrl}/todos?limit=${limit}`);
  }

  createTodo(todo: CreateTodoRequest): Observable<Todo> {
    return this.http.post<Todo>(`${this.syncUrl}/todos`, todo);
  }

  getTodo(id: string): Observable<Todo> {
    return this.http.get<Todo>(`${this.syncUrl}/todos/${id}`);
  }

  updateTodo(id: string, updates: UpdateTodoRequest): Observable<Todo> {
    return this.http.put<Todo>(`${this.syncUrl}/todos/${id}`, updates);
  }

  // ============================================
  // STREAM METHODS (Same code, different URL)
  // Supports operations >29s via API Gateway streaming
  // ============================================

  streamGetAllTodos(limit = 20): Observable<TodoList> {
    return this.http.get<TodoList>(`${this.streamUrl}/todos?limit=${limit}`);
  }

  streamCreateTodo(todo: CreateTodoRequest): Observable<Todo> {
    return this.http.post<Todo>(`${this.streamUrl}/todos`, todo);
  }

  streamGetTodo(id: string): Observable<Todo> {
    return this.http.get<Todo>(`${this.streamUrl}/todos/${id}`);
  }

  streamUpdateTodo(id: string, updates: UpdateTodoRequest): Observable<Todo> {
    return this.http.put<Todo>(`${this.streamUrl}/todos/${id}`, updates);
  }
}
