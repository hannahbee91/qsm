export const USER_SELF_SELECT = {
  id: true,
  name: true,
  email: true,
  role: true,
  age: true,
  pronouns: true,
  suspended: true,
  notifyNewEvents: true,
  discord: true,
  instagram: true,
  phoneNumber: true,
  contactEmail: true,
} as const;

export const ADMIN_USER_SELECT = {
  id: true,
  name: true,
  email: true,
  age: true,
  pronouns: true,
  role: true,
  suspended: true,
  contactEmail: true,
  phoneNumber: true,
  instagram: true,
  discord: true,
} as const;

export const PARTICIPANT_PUBLIC_SELECT = {
  id: true,
  name: true,
  pronouns: true,
} as const;
