import 'server-only';
import { appMode } from '@/lib/config';
import * as demoServices from './demo/services';
import * as production from './production';

type DemoServices = typeof import('./demo/services');

/**
 * Production mirrors every demo service signature so app/actions can switch
 * imports with a single edit. Anything missing here fails the TypeScript build.
 */
const productionServices: DemoServices = {
  getPublicState: production.getPublicState,
  getCart: production.getCart,
  addToCart: production.addToCart,
  updateCartQuantity: production.updateCartQuantity,
  removeCartItem: production.removeCartItem,
  clearCart: production.clearCart,
  reorder: production.reorder,
  toggleFavourite: production.toggleFavourite,
  updateStudentProfile: production.updateStudentProfile,
  createOrder: production.createOrder,
  vendorUpdateOrder: production.vendorUpdateOrder,
  vendorRejectOrder: production.vendorRejectOrder,
  studentCancelOrder: production.studentCancelOrder,
  verifyPayment: production.verifyPayment,
  assignRider: production.assignRider,
  riderRespond: production.riderRespond,
  riderPickup: production.riderPickup,
  riderProgress: production.riderProgress,
  riderDeliveryFailed: production.riderDeliveryFailed,
  riderComplete: production.riderComplete,
  updateMenuAvailability: production.updateMenuAvailability,
  saveMenuItem: production.saveMenuItem,
  deleteMenuItem: production.deleteMenuItem,
  addCategory: production.addCategory,
  updateVendorSettings: production.updateVendorSettings,
  updateVendorSchedule: production.updateVendorSchedule,
  addScheduleException: production.addScheduleException,
  setRiderAvailability: production.setRiderAvailability,
  vendorSaveRider: production.vendorSaveRider,
  vendorToggleRider: production.vendorToggleRider,
  adminSetVendorStatus: production.adminSetVendorStatus,
  adminSetRiderStatus: production.adminSetRiderStatus,
  adminSaveLocation: production.adminSaveLocation,
  adminToggleLocation: production.adminToggleLocation,
  resolveDispute: production.resolveDispute,
  openDispute: production.openDispute,
  markNotificationsRead: production.markNotificationsRead,
  getOrderSnapshot: production.getOrderSnapshot,
  resetDemo: production.resetDemo,
};

const services: DemoServices = appMode === 'production' ? productionServices : demoServices;

export const getPublicState = services.getPublicState;
export const getCart = services.getCart;
export const addToCart = services.addToCart;
export const updateCartQuantity = services.updateCartQuantity;
export const removeCartItem = services.removeCartItem;
export const clearCart = services.clearCart;
export const reorder = services.reorder;
export const toggleFavourite = services.toggleFavourite;
export const updateStudentProfile = services.updateStudentProfile;
export const createOrder = services.createOrder;
export const vendorUpdateOrder = services.vendorUpdateOrder;
export const vendorRejectOrder = services.vendorRejectOrder;
export const studentCancelOrder = services.studentCancelOrder;
export const verifyPayment = services.verifyPayment;
export const assignRider = services.assignRider;
export const riderRespond = services.riderRespond;
export const riderPickup = services.riderPickup;
export const riderProgress = services.riderProgress;
export const riderDeliveryFailed = services.riderDeliveryFailed;
export const riderComplete = services.riderComplete;
export const updateMenuAvailability = services.updateMenuAvailability;
export const saveMenuItem = services.saveMenuItem;
export const deleteMenuItem = services.deleteMenuItem;
export const addCategory = services.addCategory;
export const updateVendorSettings = services.updateVendorSettings;
export const updateVendorSchedule = services.updateVendorSchedule;
export const addScheduleException = services.addScheduleException;
export const setRiderAvailability = services.setRiderAvailability;
export const vendorSaveRider = services.vendorSaveRider;
export const vendorToggleRider = services.vendorToggleRider;
export const adminSetVendorStatus = services.adminSetVendorStatus;
export const adminSetRiderStatus = services.adminSetRiderStatus;
export const adminSaveLocation = services.adminSaveLocation;
export const adminToggleLocation = services.adminToggleLocation;
export const resolveDispute = services.resolveDispute;
export const openDispute = services.openDispute;
export const markNotificationsRead = services.markNotificationsRead;
export const getOrderSnapshot = services.getOrderSnapshot;
export const resetDemo = services.resetDemo;

export type { VendorMembership, Notification } from './demo/services';
