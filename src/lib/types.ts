export type TourSettings = {
  id: string;
  name: string;
  destination: string;
  start_date: string;
  end_date: string;
  description: string;
  cover_image_path: string | null;
  currency: string;
};

export type Member = {
  id: string;
  name: string;
  archived: boolean;
  created_at: string;
};

export type Expense = {
  id: string;
  title: string;
  amount: number;
  category: string;
  expense_date: string;
  payer: string;
  description: string;
  receipt_path: string | null;
  deleted: boolean;
  created_at: string;
};

export type Payment = {
  id: string;
  member_id: string;
  amount: number;
  payment_at: string;
  method: "Cash" | "bKash" | "Nagad" | "Bank" | "Other";
  reference: string;
  note: string;
  deleted: boolean;
  created_at: string;
};

export type ActivityEvent = {
  id: string;
  action: "create" | "update" | "archive" | "delete";
  entity_type: "tour" | "member" | "expense" | "payment";
  entity_id: string;
  message: string;
  created_at: string;
};
