const clean = (url: string | undefined, fallback: string) => (url || fallback).replace(/\/$/, '');

export const API_URL = clean(import.meta.env.VITE_API_URL as string | undefined, 'http://localhost:4100');
export const USER_URL = clean(import.meta.env.VITE_USER_URL as string | undefined, 'http://localhost:5180');
export const API_BASE = `${API_URL}/api/v1`;
