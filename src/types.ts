export interface Booking {
  id: string;
  date: string;
  time: string;
  title: string;
  duration: string;
  description: string;
  available: boolean;
  isGroup?: boolean;
  bookedBy?: {
    name: string;
    email: string;
    phone?: string;
    note?: string;
  };
  groupBookings?: Array<{
    name: string;
    email: string;
    phone?: string;
    note?: string;
  }>;
}

export interface ContentPackage {
  id: string;
  title: string;
  price: number;
  description: string;
  details: string[];
  image: string;
  badge?: string;
}

export interface SubscriptionTier {
  id: string;
  title: string;
  price: string;
  frequency: string;
  description: string;
  details: string[];
  image: string;
}
