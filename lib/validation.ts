import { z } from 'zod';

export const checkoutSchema = z.object({
  locationId: z.string().min(1),
  handoffPointId: z.string().min(1),
  paymentMethod: z.enum(['cash', 'upi']),
  deliveryInstructions: z.string().trim().max(240).optional().default(''),
  idempotencyKey: z.string().min(8).max(120),
});
export type CheckoutInput = z.infer<typeof checkoutSchema>;

export const cartItemSchema = z.object({
  itemId: z.string().min(1),
  quantity: z.number().int().min(1).max(20),
  selections: z.array(z.object({
    groupId: z.string().min(1),
    optionIds: z.array(z.string().min(1)).max(8),
  })).max(20),
  instructions: z.string().trim().max(240).optional(),
});

export const otpSchema = z.object({
  orderId: z.string().min(1),
  otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code.'),
});

export const itemOptionInputSchema = z.object({
  id: z.string().min(1).max(80),
  label: z.string().trim().min(1).max(80),
  pricePaise: z.number().int().min(0).max(1000000),
  available: z.boolean().default(true),
  veg: z.boolean().optional(),
});

export const optionGroupInputSchema = z.object({
  id: z.string().min(1).max(80),
  name: z.string().trim().min(1).max(80),
  type: z.enum(['single', 'multi']),
  required: z.boolean(),
  min: z.number().int().min(0).max(20),
  max: z.number().int().min(0).max(20),
  options: z.array(itemOptionInputSchema).max(20),
}).refine((group) => group.max >= group.min, {
  message: 'Maximum selections must be at least the minimum.',
  path: ['max'],
});

export const menuItemSchema = z.object({
  name: z.string().trim().min(2).max(80),
  subcategory: z.string().trim().max(80).default(''),
  description: z.string().trim().max(280).default(''),
  pricePaise: z.number().int().min(100).max(1000000),
  categoryId: z.string().min(1),
  image: z.string().trim().max(250000).default(''),
  veg: z.boolean().default(true),
  prepMinutes: z.number().int().min(5).max(180),
  popular: z.boolean().default(false),
  portionLabel: z.string().trim().max(80).default(''),
  sortOrder: z.number().int().min(0).max(10000).default(0),
  availableFromMinute: z.number().int().min(0).max(1439).nullable().default(null),
  availableToMinute: z.number().int().min(0).max(1439).nullable().default(null),
  optionGroups: z.array(optionGroupInputSchema).max(20).optional(),
}).superRefine((item, context) => {
  const hasFrom = item.availableFromMinute !== null;
  const hasTo = item.availableToMinute !== null;
  if (hasFrom !== hasTo) {
    context.addIssue({
      code: 'custom',
      message: 'Set both the start and end of an item availability window.',
      path: [hasFrom ? 'availableToMinute' : 'availableFromMinute'],
    });
  }
});

export const vendorSettingsSchema = z.object({
  acceptingOrders: z.boolean(),
  paused: z.boolean(),
  pauseReason: z.string().trim().max(160).default(''),
  deliveryEnabled: z.boolean(),
  minOrderPaise: z.number().int().min(0).max(100000),
  deliveryFeePaise: z.number().int().min(0).max(100000),
  prepTimeMinutes: z.number().int().min(5).max(180),
  capacity: z.number().int().min(0).max(500),
  cash: z.boolean(),
  upi: z.boolean(),
});

export const weeklyIntervalSchema = z.object({
  day: z.number().int().min(0).max(6),
  startMinute: z.number().int().min(0).max(1439),
  endMinute: z.number().int().min(0).max(1439),
});

export const scheduleSchema = z.object({
  intervals: z.array(weeklyIntervalSchema).max(28),
  exceptionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional().default(''),
  exceptionClosed: z.boolean().default(true),
  exceptionLabel: z.string().trim().max(80).default(''),
});

export function zodError(error: z.ZodError): string {
  return error.issues.map((issue) => issue.message).join(' ');
}
