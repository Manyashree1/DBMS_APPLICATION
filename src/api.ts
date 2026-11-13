import axios from 'axios';

export const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach Authorization Bearer token automatically if available
api.interceptors.request.use((config) => {
  const token = typeof window !== 'undefined' ? localStorage.getItem('findit_token') : null;
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Clear stale token if server rejects it with 401
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const url: string = error?.config?.url || '';
    if (status === 401 && !url.includes('/auth/login') && !url.includes('/auth/register')) {
      if (typeof window !== 'undefined') {
        const hadToken = !!localStorage.getItem('findit_token');
        localStorage.removeItem('findit_token');
        delete api.defaults.headers.common['Authorization'];
        if (hadToken) {
          window.dispatchEvent(new CustomEvent('findit:auth-expired'));
        }
      }
    }
    return Promise.reject(error);
  }
);

export function setAuthToken(token: string | null) {
  if (typeof window !== 'undefined') {
    if (token) {
      localStorage.setItem('findit_token', token);
      api.defaults.headers.common['Authorization'] = `Bearer ${token}`;
    } else {
      localStorage.removeItem('findit_token');
      delete api.defaults.headers.common['Authorization'];
    }
  }
}

export interface User {
  user_id: number;
  full_name: string;
  campus_email: string;
  role: 'STUDENT' | 'STAFF' | 'ADMIN';
  department?: string;
  registration_number?: string;
  phone?: string;
  account_status?: string;
}

export interface Category {
  category_id: number;
  category_name: string;
  description?: string;
}

export interface CampusLocation {
  location_id: number;
  building_name: string;
  area_name: string;
  floor_number?: string;
  landmark?: string;
}

export interface LostReport {
  lost_report_id: number;
  item_title: string;
  public_description: string;
  private_identifying_details?: string;
  lost_datetime: string;
  status: 'OPEN' | 'MATCHED' | 'RESOLVED' | 'CANCELLED';
  created_at: string;
  category_id: number;
  category_name: string;
  location_id: number;
  building_name: string;
  area_name: string;
  landmark?: string;
  user_id: number;
  reporter_name?: string;
  primary_image_url?: string;
  images?: Array<{ image_id: number; image_url: string; is_primary: number }>;
}

export interface FoundItem {
  found_item_id: number;
  item_title: string;
  public_description: string;
  found_datetime: string;
  status: 'PENDING_REVIEW' | 'AVAILABLE' | 'RESERVED' | 'RETURNED' | 'ARCHIVED';
  created_at: string;
  category_id: number;
  category_name: string;
  found_location_id: number;
  storage_location_id?: number;
  building_name?: string;
  area_name?: string;
  found_building_name?: string;
  found_area_name?: string;
  storage_building_name?: string;
  storage_area_name?: string;
  finder_name?: string;
  custodian_name?: string;
  primary_image_url?: string;
  images?: Array<{ image_id: number; image_url: string; is_primary: number }>;
  questions?: Array<{ question_id: number; question_text: string }>;
}

export interface Claim {
  claim_id: number;
  found_item_id: number;
  claimant_user_id: number;
  linked_lost_report_id?: number;
  claim_description: string;
  claim_status: 'PENDING' | 'UNDER_REVIEW' | 'APPROVED' | 'REJECTED' | 'WITHDRAWN';
  status?: string;
  created_at?: string;
  submitted_at?: string;
  reviewed_at?: string;
  decision_notes?: string;
  claimant_name?: string;
  claimant_email?: string;
  claimant_phone?: string;
  registration_number?: string;
  department?: string;
  item_title?: string;
  item_status?: string;
  category_name?: string;
  building_name?: string;
  reviewer_name?: string;
  response_count?: number;
  correct_response_count?: number;
  handover_id?: number;
  handover_datetime?: string;
  receiver_confirmed?: number;
}
