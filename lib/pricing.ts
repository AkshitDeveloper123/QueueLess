import { isMenuItemAvailableAt } from './schedule';
import type { CartItem, CartSelection, MenuItem, PriceBreakdown, Vendor } from './types';

export interface ResolvedCartItem {
  cartItem: CartItem;
  item: MenuItem;
  unitPricePaise: number;
  lineTotalPaise: number;
  optionDetails: Array<{ groupName: string; optionLabel: string; pricePaise: number }>;
}

export function resolveCartItem(cartItem: CartItem, item: MenuItem): ResolvedCartItem {
  const optionDetails: ResolvedCartItem['optionDetails'] = [];
  for (const group of item.optionGroups) {
    const selected = cartItem.selections.find((selection) => selection.groupId === group.id)?.optionIds ?? [];
    for (const optionId of selected) {
      const option = group.options.find((candidate) => candidate.id === optionId);
      if (option) {
        optionDetails.push({ groupName: group.name, optionLabel: option.label, pricePaise: option.pricePaise });
      }
    }
  }
  const unitPricePaise = item.pricePaise + optionDetails.reduce((sum, option) => sum + option.pricePaise, 0);
  return {
    cartItem,
    item,
    unitPricePaise,
    lineTotalPaise: unitPricePaise * cartItem.quantity,
    optionDetails,
  };
}

export function calculatePricing(
  resolved: ResolvedCartItem[],
  vendor: Vendor,
  locationExtraFeePaise = 0,
): PriceBreakdown {
  const subtotalPaise = resolved.reduce((sum, entry) => sum + entry.lineTotalPaise, 0);
  const deliveryFeePaise = resolved.length ? vendor.deliveryFeePaise + locationExtraFeePaise : 0;
  const discountPaise = 0; // No promotion is active in the initial release.
  return {
    subtotalPaise,
    deliveryFeePaise,
    discountPaise,
    totalPaise: Math.max(0, subtotalPaise + deliveryFeePaise - discountPaise),
  };
}

export function validateSelections(item: MenuItem, selections: CartSelection[]): string | null {
  for (const group of item.optionGroups) {
    const selected = selections.find((selection) => selection.groupId === group.id)?.optionIds ?? [];
    if (group.required && selected.length < Math.max(1, group.min)) {
      return `Choose ${group.min === 1 && group.type === 'single' ? 'an option' : `at least ${group.min} options`} for ${group.name}.`;
    }
    if (group.type === 'single' && selected.length > 1) return `Choose only one option for ${group.name}.`;
    if (selected.length > group.max) return `Choose no more than ${group.max} options for ${group.name}.`;
    for (const optionId of selected) {
      const option = group.options.find((candidate) => candidate.id === optionId);
      if (!option) return `An option selected for ${group.name} is no longer available. Please choose again.`;
      if (!option.available) return `${option.label} is currently unavailable.`;
    }
  }
  return null;
}

export interface CartValidation {
  errors: string[];
  resolved: ResolvedCartItem[];
  pricing: PriceBreakdown;
  vendorId?: string;
}

export function validateCart(
  cart: CartItem[],
  menuItems: MenuItem[],
  vendors: Vendor[],
  locationExtraFeePaise = 0,
): CartValidation {
  const errors: string[] = [];
  const resolved: ResolvedCartItem[] = [];
  const vendorIds = new Set(cart.map((entry) => entry.vendorId));
  const vendorId = vendorIds.values().next().value as string | undefined;

  if (vendorIds.size > 1) errors.push('A checkout can contain items from only one vendor. Please place separate orders.');
  if (!cart.length) errors.push('Your cart is empty.');

  for (const entry of cart) {
    const item = menuItems.find((candidate) => candidate.id === entry.itemId);
    if (!item) {
      errors.push('An item in your cart is no longer on the menu.');
      continue;
    }
    if (item.vendorId !== entry.vendorId) errors.push(`${item.name} no longer belongs to this vendor.`);
    if (!item.available) errors.push(`${item.name} is sold out. Remove it to continue.`);
    if (!isMenuItemAvailableAt(item)) errors.push(`${item.name} is outside its serving window. Remove it to continue.`);
    if (entry.quantity < 1 || entry.quantity > 20) errors.push(`Choose a valid quantity for ${item.name}.`);
    if (entry.instructions && entry.instructions.length > 240) errors.push(`Instructions for ${item.name} are too long.`);
    const selectionError = validateSelections(item, entry.selections);
    if (selectionError) errors.push(`${item.name}: ${selectionError}`);
    if (!errors.length || !errors.some((error) => error.includes(item.name))) resolved.push(resolveCartItem(entry, item));
  }

  const vendor = vendors.find((candidate) => candidate.id === vendorId);
  const pricing = calculatePricing(resolved, vendor ?? ({} as Vendor), locationExtraFeePaise);
  if (vendor && pricing.subtotalPaise < vendor.minOrderPaise) {
    errors.push(`Minimum order for ${vendor.name} is ${(vendor.minOrderPaise / 100).toFixed(0)} rupees.`);
  }
  return { errors, resolved, pricing, vendorId };
}
