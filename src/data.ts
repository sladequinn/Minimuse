import { Booking, ContentPackage, SubscriptionTier } from "./types";

export const BOOKING_PASSWORD = "MUSE2026";
export const ADMIN_PASSWORD = "admin";

export const PRE_SEEDED_BOOKINGS: Booking[] = [];

export const CONTENT_PACKAGES: ContentPackage[] = [
  {
    id: "pkg-50",
    title: "Basic",
    price: 50,
    description: "Includes basic content.",
    details: [],
    image: "https://images.unsplash.com/photo-1549490349-8643362247b5?auto=format&fit=crop&q=80&w=600&blur=20&grayscale=true"
  },
  {
    id: "pkg-100",
    title: "Standard",
    price: 100,
    description: "Contains significantly more content than the previous tier.",
    details: [],
    image: "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&q=80&w=600&blur=25&grayscale=true",
    badge: "Selected"
  },
  {
    id: "pkg-200",
    title: "Premium",
    price: 200,
    description: "Our maximum volume of content for complete focus.",
    details: [],
    image: "https://images.unsplash.com/photo-1509631179647-0177331693ae?auto=format&fit=crop&q=80&w=600&blur=30&grayscale=true"
  }
];

export const SUBSCRIPTION_TIER: SubscriptionTier = {
  id: "sub-tier",
  title: "All Access",
  price: "45",
  frequency: "month",
  description: "Complete key to the digital archive.",
  details: [],
  image: "https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?auto=format&fit=crop&q=80&w=600&blur=35&grayscale=true"
};
