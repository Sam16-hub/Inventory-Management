import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Account } from './inventory.models';

@Injectable({ providedIn: 'root' })
export class AuthApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/auth';

  register(name: string, email: string, password: string) {
    return firstValueFrom(
      this.http.post<Account>(`${this.baseUrl}/register`, { name, email, password }),
    );
  }

  login(email: string, password: string) {
    return firstValueFrom(
      this.http.post<Account>(`${this.baseUrl}/login`, { email, password }),
    );
  }

  getProfile() {
    return firstValueFrom(this.http.get<Account>(`${this.baseUrl}/me`));
  }

  updateProfile(name: string, email: string) {
    return firstValueFrom(
      this.http.patch<Account>(`${this.baseUrl}/profile`, { name, email }),
    );
  }

  changePassword(currentPassword: string, newPassword: string) {
    return firstValueFrom(
      this.http.post<{ message: string }>(`${this.baseUrl}/password`, {
        currentPassword,
        newPassword,
      }),
    );
  }

  logout() {
    return firstValueFrom(this.http.post<void>(`${this.baseUrl}/logout`, {}));
  }
}