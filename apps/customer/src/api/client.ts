/**
 * Bamanus Shop — API Client
 * Supabase-based API with fallback to mock data for development
 */

import { createSupabaseClient, isSupabaseConfigured } from "@/utils/supabase";
import type { Database } from "@/types/database";
import { client } from "@/config/client";
import type {
  Category,
  Product,
  Store,
  Address,
  Order,
  PaymentMethod,
  OrderStatus,
  ProductStatus,
  PaymentStatus,
  DeliveryStatus,
  StoreStatus,
  GnfAmount,
  Uuid,
  PhoneE164,
  IsoDateTime,
  DeliveryPartner,
  CommissionRule,
} from "@bamanashop/contracts";
import {
  MOCK_CATEGORIES,
  MOCK_STORE,
  MOCK_PRODUCTS,
  MOCK_DELIVERY_PARTNER,
} from "@bamanashop/contracts";

const supabase = createSupabaseClient();

// Check if we're in mock mode (no Supabase config)
const isMockMode = !isSupabaseConfigured;

// ---------------------------------------------------------------------------
// DB row -> contract entity mappers
// database.ts rows carry plain `string`/`number` ids and amounts, while the
// shared contracts brand them (Uuid, GnfAmount, PhoneE164). Map explicitly at
// the boundary instead of casting through `any` or `unknown`.
type OrderRow = Database["public"]["Tables"]["orders"]["Row"];
type ProductRow = Database["public"]["Tables"]["products"]["Row"];
type StoreRow = Database["public"]["Tables"]["stores"]["Row"];
type CategoryRow = Database["public"]["Tables"]["categories"]["Row"];
type AddressRow = Database["public"]["Tables"]["addresses"]["Row"];
type DeliveryPartnerRow =
  Database["public"]["Tables"]["delivery_partners"]["Row"];
type CommissionRuleRow =
  Database["public"]["Tables"]["commission_rules"]["Row"];

function mapOrder(row: OrderRow): Order {
  return {
    ...row,
    id: row.id as Uuid,
    customer_id: row.customer_id as Uuid,
    store_id: row.store_id as Uuid,
    delivery_address_id: row.delivery_address_id as Uuid,
    assigned_courier_id: row.assigned_courier_id as Uuid | null,
    assigned_partner_id: row.assigned_partner_id as Uuid | null,
    status: row.status as OrderStatus,
    payment_method: row.payment_method as PaymentMethod,
    payment_status: row.payment_status as PaymentStatus,
    delivery_status: row.delivery_status as DeliveryStatus,
    subtotal_gnf: row.subtotal_gnf as GnfAmount,
    delivery_fee_gnf: row.delivery_fee_gnf as GnfAmount,
    payment_fee_gnf: row.payment_fee_gnf as GnfAmount,
    total_gnf: row.total_gnf as GnfAmount,
    commission_gnf: row.commission_gnf as GnfAmount,
    courier_cost_gnf: row.courier_cost_gnf as GnfAmount,
    delivery_address_snapshot:
      row.delivery_address_snapshot as Order["delivery_address_snapshot"],
    seller_payable_gnf: row.seller_payable_gnf as GnfAmount,
    prepared_at: row.prepared_at as IsoDateTime | null,
    ready_for_pickup_at: row.ready_for_pickup_at as IsoDateTime | null,
    picked_up_at: row.picked_up_at as IsoDateTime | null,
    delivered_at: row.delivered_at as IsoDateTime | null,
    cancelled_at: row.cancelled_at as IsoDateTime | null,
    created_at: row.created_at as IsoDateTime,
    updated_at: row.updated_at as IsoDateTime,
  };
}

function mapProduct(row: ProductRow): Product {
  return {
    ...row,
    id: row.id as Uuid,
    store_id: row.store_id as Uuid,
    category_id: row.category_id as Uuid,
    price_gnf: row.price_gnf as GnfAmount,
    compare_at_price_gnf: row.compare_at_price_gnf as GnfAmount | null,
    status: row.status as ProductStatus,
    created_at: row.created_at as IsoDateTime,
    updated_at: row.updated_at as IsoDateTime,
    images: [],
  };
}

function mapStore(row: StoreRow): Store {
  return {
    ...row,
    id: row.id as Uuid,
    seller_id: row.seller_id as Uuid,
    phone: row.phone as PhoneE164,
    status: row.status as StoreStatus,
    opening_hours: row.opening_hours as Record<string, string>,
    created_at: row.created_at as IsoDateTime,
    updated_at: row.updated_at as IsoDateTime,
  };
}

function mapCategory(row: CategoryRow): Category {
  return {
    ...row,
    id: row.id as Uuid,
    parent_id: row.parent_id as Uuid | null,
    created_at: row.created_at as IsoDateTime,
    updated_at: row.updated_at as IsoDateTime,
  };
}

function mapAddress(row: AddressRow): Address {
  return {
    ...row,
    id: row.id as Uuid,
    user_id: row.user_id as Uuid,
    phone: row.phone as PhoneE164,
    created_at: row.created_at as IsoDateTime,
    updated_at: row.updated_at as IsoDateTime,
  };
}

function mapDeliveryPartner(row: DeliveryPartnerRow): DeliveryPartner {
  return {
    ...row,
    id: row.id as Uuid,
    contact_phone: row.contact_phone as PhoneE164,
    base_fee_gnf: row.base_fee_gnf as GnfAmount,
    per_km_fee_gnf: row.per_km_fee_gnf as GnfAmount,
    cod_handling_fee_gnf: row.cod_handling_fee_gnf as GnfAmount,
    created_at: row.created_at as IsoDateTime,
    updated_at: row.updated_at as IsoDateTime,
  };
}

function mapCommissionRule(row: CommissionRuleRow): CommissionRule {
  return {
    ...row,
    id: row.id as Uuid,
    scope: row.scope as "global" | "category" | "store",
    scope_id: row.scope_id as Uuid | null,
    min_order_gnf: row.min_order_gnf as GnfAmount | null,
    max_commission_gnf: row.max_commission_gnf as GnfAmount | null,
    effective_from: row.effective_from as IsoDateTime,
    effective_to: row.effective_to as IsoDateTime | null,
    created_at: row.created_at as IsoDateTime,
    updated_at: row.updated_at as IsoDateTime,
  };
}

// ============================================================================
// Generic API Helpers
// ============================================================================

// Preserve the table literal type so Supabase query builder methods resolve to
// the correct row type instead of collapsing to `never`.
type TableName = keyof Database["public"]["Tables"];

async function from<Tables extends TableName>(table: Tables) {
  return supabase.from(table);
}

export type {
  Category,
  Product,
  Store,
  Address,
  Order,
  PaymentMethod,
  OrderStatus,
  ProductStatus,
  PaymentStatus,
  DeliveryStatus,
  StoreStatus,
  GnfAmount,
  Uuid,
  PhoneE164,
  IsoDateTime,
};

export async function fetchFeaturedProducts(): Promise<Product[]> {
  return fetchProducts({ featured: true, limit: 10 });
}

export async function fetchFeaturedStores(): Promise<Store[]> {
  return fetchStores({ limit: 10 });
}

// ============================================================================
// Categories
// ============================================================================

export async function fetchCategories(): Promise<Category[]> {
  if (isMockMode) return MOCK_CATEGORIES;

  const { data, error } = await (
    await from("categories")
  )
    .select("*")
    .eq("is_active", true)
    .order("display_order");

  if (error) throw error;
  return (data ?? []).map(mapCategory);
}

export async function fetchCategoryWithProducts(
  slug: string,
): Promise<{ category: Category | null; products: Product[] }> {
  if (isMockMode) {
    const category = MOCK_CATEGORIES.find((c) => c.slug === slug) ?? null;
    const products = category
      ? MOCK_PRODUCTS.filter((p) => p.category_id === category.id)
      : [];
    return { category, products };
  }

  const { data: categoryData } = await (
    await from("categories")
  )
    .select("*")
    .eq("slug", slug)
    .eq("is_active", true)
    .single();

  if (!categoryData) return { category: null, products: [] };

  const { data: products } = await (
    await from("products")
  )
    .select("*")
    .eq("category_id", categoryData.id)
    .eq("status", "active")
    .order("created_at", { ascending: false });

  return {
    category: categoryData ? mapCategory(categoryData) : null,
    products: (products ?? []).map(mapProduct),
  };
}

// ============================================================================
// Stores
// ============================================================================

export async function fetchStores(params?: {
  categoryId?: string;
  search?: string;
  limit?: number;
  offset?: number;
}): Promise<Store[]> {
  if (isMockMode) return [MOCK_STORE];

  let query = (await from("stores")).select("*").eq("status", "active");

  if (params?.search) {
    query = query.ilike("name", `%${params.search}%`);
  }

  if (params?.limit) {
    query = query.limit(params.limit);
  }
  if (params?.offset) {
    query = query.range(
      params.offset,
      params.offset + (params.limit ?? 20) - 1,
    );
  }

  const { data, error } = await query.order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapStore);
}

export async function fetchStore(id: string): Promise<Store | null> {
  if (isMockMode) return id === MOCK_STORE.id ? MOCK_STORE : null;

  const { data, error } = await (
    await from("stores")
  )
    .select("*")
    .eq("id", id)
    .eq("status", "active")
    .single();

  if (error) return null;
  return data ? mapStore(data) : null;
}

// ============================================================================
// Delivery Partners
// ============================================================================

export async function fetchDeliveryPartners(): Promise<DeliveryPartner[]> {
  if (isMockMode) return [MOCK_DELIVERY_PARTNER];

  const { data, error } = await (
    await from("delivery_partners")
  )
    .select("*")
    .eq("is_active", true)
    .order("base_fee_gnf");

  if (error) throw error;
  return (data ?? []).map(mapDeliveryPartner);
}

export async function fetchDeliveryPartner(
  id: string,
): Promise<DeliveryPartner | null> {
  if (isMockMode)
    return id === MOCK_DELIVERY_PARTNER.id ? MOCK_DELIVERY_PARTNER : null;

  const { data, error } = await (
    await from("delivery_partners")
  )
    .select("*")
    .eq("id", id)
    .eq("is_active", true)
    .single();

  if (error) return null;
  return data ? mapDeliveryPartner(data) : null;
}

// ============================================================================
// Commission Rules
// ============================================================================

export async function fetchCommissionRules(): Promise<CommissionRule[]> {
  if (isMockMode) return [];

  const now = new Date().toISOString();
  const { data, error } = await (
    await from("commission_rules")
  )
    .select("*")
    .eq("is_active", true)
    .lte("effective_from", now)
    .or(`effective_to.is.null,effective_to.gte.${now}`)
    .order("scope", { ascending: false }); // store > category > global

  if (error) throw error;
  return (data ?? []).map(mapCommissionRule);
}

export async function fetchStoreProducts(
  storeId: string,
  categoryId?: string,
): Promise<Product[]> {
  if (isMockMode)
    return MOCK_PRODUCTS.filter(
      (p) =>
        p.store_id === storeId && (!categoryId || p.category_id === categoryId),
    );

  let query = (await from("products"))
    .select("*")
    .eq("store_id", storeId)
    .eq("status", "active");

  if (categoryId) {
    query = query.eq("category_id", categoryId);
  }

  const { data, error } = await query.order("is_featured", {
    ascending: false,
  });
  if (error) throw error;
  return (data ?? []).map(mapProduct);
}

// ============================================================================
// Products
// ============================================================================

export async function fetchProducts(params?: {
  storeId?: string;
  categoryId?: string;
  search?: string;
  featured?: boolean;
  limit?: number;
  offset?: number;
}): Promise<Product[]> {
  if (isMockMode)
    return MOCK_PRODUCTS.filter((p) => {
      if (params?.storeId && p.store_id !== params.storeId) return false;
      if (params?.categoryId && p.category_id !== params.categoryId)
        return false;
      if (params?.featured !== undefined && p.is_featured !== params.featured)
        return false;
      if (params?.search) {
        const search = params.search.toLowerCase();
        return p.name.toLowerCase().includes(search);
      }
      return true;
    });

  let query = (await from("products")).select("*").eq("status", "active");

  if (params?.storeId) query = query.eq("store_id", params.storeId);
  if (params?.categoryId) query = query.eq("category_id", params.categoryId);
  if (params?.featured) query = query.eq("is_featured", true);
  if (params?.search) query = query.ilike("name", `%${params.search}%`);
  if (params?.limit) query = query.limit(params.limit);
  if (params?.offset)
    query = query.range(
      params.offset,
      params.offset + (params.limit ?? 20) - 1,
    );

  const { data, error } = await query.order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapProduct);
}

export async function fetchProduct(id: string): Promise<Product | null> {
  if (isMockMode) return MOCK_PRODUCTS.find((p) => p.id === id) ?? null;

  const { data, error } = await (
    await from("products")
  )
    .select("*")
    .eq("id", id)
    .eq("status", "active")
    .single();

  if (error) return null;
  return data ? mapProduct(data) : null;
}

export async function fetchProductImages(productId: string): Promise<string[]> {
  if (isMockMode) return [];

  const { data, error } = await (
    await from("product_images")
  )
    .select("url")
    .eq("product_id", productId)
    .order("display_order");

  if (error) throw error;
  return data?.map((i) => i.url) ?? [];
}

// ============================================================================
// Cart (local persistence with AsyncStorage)
// ============================================================================

import AsyncStorage from "@react-native-async-storage/async-storage";

const CART_STORAGE_KEY = `@${client.id}:cart`;

export interface CartItem {
  product: Product;
  quantity: number;
}

export async function getCart(): Promise<CartItem[]> {
  try {
    const stored = await AsyncStorage.getItem(CART_STORAGE_KEY);
    return stored ? JSON.parse(stored) : [];
  } catch {
    return [];
  }
}

export async function addToCart(
  product: Product,
  quantity: number = 1,
): Promise<void> {
  const cart = await getCart();
  const existingIndex = cart.findIndex((i) => i.product.id === product.id);

  if (existingIndex >= 0) {
    cart[existingIndex].quantity += quantity;
  } else {
    cart.push({ product, quantity });
  }

  await AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
}

export async function updateCartQuantity(
  productId: string,
  quantity: number,
): Promise<void> {
  const cart = await getCart();
  const updated =
    quantity <= 0
      ? cart.filter((i) => i.product.id !== productId)
      : cart.map((i) => (i.product.id === productId ? { ...i, quantity } : i));

  await AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(updated));
}

export async function removeFromCart(productId: string): Promise<void> {
  const cart = await getCart();
  const updated = cart.filter((i) => i.product.id !== productId);
  await AsyncStorage.setItem(CART_STORAGE_KEY, JSON.stringify(updated));
}

export async function clearCart(): Promise<void> {
  await AsyncStorage.removeItem(CART_STORAGE_KEY);
}

// ============================================================================
// Addresses
// ============================================================================

export async function fetchAddresses(): Promise<Address[]> {
  if (isMockMode)
    return [
      {
        id: "addr-1" as Uuid,
        user_id: "mock-user" as Uuid,
        label: "Domicile",
        commune: "Matam",
        quartier: "Hamdallaye",
        landmark: "Près de la mosquée",
        phone: "+224620000000" as PhoneE164,
        is_default: true,
        created_at: new Date().toISOString() as IsoDateTime,
        updated_at: new Date().toISOString() as IsoDateTime,
      },
    ];

  const { data, error } = await (
    await from("addresses")
  )
    .select("*")
    .order("is_default", { ascending: false });

  if (error) throw error;
  return (data ?? []).map(mapAddress);
}

export async function createAddress(
  address: Omit<Address, "id" | "created_at" | "updated_at">,
): Promise<Address> {
  if (isMockMode)
    return {
      ...address,
      id: "mock-new" as Uuid,
      created_at: "" as IsoDateTime,
      updated_at: "" as IsoDateTime,
    };

  const { data, error } = await (
    await from("addresses")
  )
    .insert(address)
    .select()
    .single();

  if (error) throw error;
  return mapAddress(data!);
}

export async function updateAddress(
  id: string,
  updates: Partial<Address>,
): Promise<Address> {
  if (isMockMode) return { ...updates, id } as Address;

  const { data, error } = await (
    await from("addresses")
  )
    .update(updates)
    .eq("id", id)
    .select()
    .single();

  if (error) throw error;
  return mapAddress(data!);
}

export async function deleteAddress(id: string): Promise<void> {
  if (isMockMode) return;

  const { error } = await (await from("addresses")).delete().eq("id", id);
  if (error) throw error;
}

export async function setDefaultAddress(id: string): Promise<void> {
  if (isMockMode) return;

  // First unset all defaults
  await (await from("addresses")).update({ is_default: false }).neq("id", id);
  // Then set the new default
  const { error } = await (
    await from("addresses")
  )
    .update({ is_default: true })
    .eq("id", id);
  if (error) throw error;
}

// ============================================================================
// Orders
// ============================================================================

export async function fetchOrders(params?: {
  status?: OrderStatus;
  limit?: number;
  offset?: number;
}): Promise<Order[]> {
  if (isMockMode) return [];

  let query = (await from("orders")).select(`
    *,
    order_items (
      *,
      product:products (
        name,
        slug
      )
    ),
    delivery_jobs (
      id,
      status,
      courier:courier_profiles (
        id,
        user:profiles (
          full_name,
          phone
        )
      )
    )
  `);

  if (params?.status) {
    query = query.eq("status", params.status);
  }

  query = query.order("created_at", { ascending: false });

  if (params?.limit) query = query.limit(params.limit);
  if (params?.offset)
    query = query.range(
      params.offset,
      params.offset + (params.limit ?? 20) - 1,
    );

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map(mapOrder);
}

export async function fetchOrder(id: string): Promise<Order | null> {
  if (isMockMode) return null;

  const { data, error } = await (
    await from("orders")
  )
    .select(
      `
      *,
      order_items (
        *,
        product:products (
          name,
          slug,
          price_gnf
        )
      ),
      payment:payments (*),
      delivery_jobs (
        *,
        courier:courier_profiles (
          id,
          user:profiles (
            full_name,
            phone
          )
        ),
        delivery_events (*),
        delivery_proofs (*)
      )
    `,
    )
    .eq("id", id)
    .single();

  if (error) return null;
  return data ? mapOrder(data) : null;
}

export interface PlacedOrderResult {
  orderId: string;
  paymentId: string;
  receiptCode: string | null;
  paymentStatus: PaymentStatus;
  totalGnf: number;
}

function firstRpcRow<T>(data: unknown): T | undefined {
  if (Array.isArray(data)) return data[0] as T | undefined;
  if (data && typeof data === "object") return data as T;
  return undefined;
}

/**
 * Crée la commande côté serveur. Les prix, frais, commission et montants sont
 * calculés en base à partir des produits : le client ne peut pas les imposer.
 */
export async function placeOrder(params: {
  storeId: string;
  deliveryAddressId: string;
  paymentMethod: PaymentMethod;
  items: Array<{ productId: string; quantity: number }>;
  idempotencyKey: string;
}): Promise<PlacedOrderResult> {
  if (isMockMode) {
    throw new Error(
      "Backend non configuré : aucune commande ne peut être créée.",
    );
  }

  const { data, error } = await supabase.rpc("place_order", {
    p_store_id: params.storeId,
    p_delivery_address_id: params.deliveryAddressId,
    p_payment_method: params.paymentMethod,
    p_items: params.items.map((item) => ({
      product_id: item.productId,
      quantity: item.quantity,
    })),
    p_idempotency_key: params.idempotencyKey,
  });

  if (error) throw error;

  const row = firstRpcRow<{
    o_order_id: string;
    o_payment_id: string;
    o_receipt_code: string | null;
    o_payment_status: string;
    o_total_gnf: number;
  }>(data);

  if (!row?.o_order_id) {
    throw new Error("Le serveur n'a pas confirmé la création de la commande.");
  }

  return {
    orderId: row.o_order_id,
    paymentId: row.o_payment_id,
    receiptCode: row.o_receipt_code,
    paymentStatus: row.o_payment_status as PaymentStatus,
    totalGnf: Number(row.o_total_gnf),
  };
}

export async function cancelOrder(
  orderId: string,
  reason: string,
): Promise<void> {
  if (isMockMode) return;

  const { error } = await (
    await from("orders")
  )
    .update({
      status: "cancelled",
      cancellation_reason: reason,
      cancelled_at: new Date().toISOString(),
    })
    .eq("id", orderId);

  if (error) throw error;
}

// ============================================================================
// Delivery Tracking
// ============================================================================

export async function fetchDeliveryJob(jobId: string) {
  if (isMockMode) return null;

  const { data, error } = await (
    await from("delivery_jobs")
  )
    .select(
      `
      *,
      courier:courier_profiles (
        id,
        user:profiles (
          full_name,
          phone
        ),
        vehicle_type,
        vehicle_plate
      ),
      delivery_events (
        *,
        actor:profiles (
          full_name
        )
      ),
      delivery_proofs (*)
    `,
    )
    .eq("id", jobId)
    .single();

  if (error) return null;
  return data;
}

export async function subscribeToDeliveryJob(
  jobId: string,
  callback: (job: Record<string, unknown>) => void,
) {
  if (isMockMode) return () => {};

  const channel = supabase
    .channel(`delivery-job:${jobId}`)
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "delivery_jobs",
        filter: `id=eq.${jobId}`,
      },
      (payload) => callback(payload.new),
    )
    .on(
      "postgres_changes",
      {
        event: "*",
        schema: "public",
        table: "delivery_events",
        filter: `delivery_job_id=eq.${jobId}`,
      },
      (payload) => callback(payload.new),
    )
    .subscribe();

  return () => channel.unsubscribe();
}

// ============================================================================
// Payments
// ============================================================================

export interface MobilePaymentInitiation {
  /** false = prestataire non activé/configuré : aucun débit effectué. */
  configured: boolean;
  paymentId: string;
  status: PaymentStatus;
  amountGnf: number;
  receiptCode: string | null;
  paymentUrl: string | null;
  message?: string;
}

async function readFunctionError(error: unknown): Promise<string> {
  const context = (error as { context?: Response } | null)?.context;
  if (context && typeof context.clone === "function") {
    try {
      const body = (await context.clone().json()) as {
        message?: unknown;
        error?: unknown;
      };
      if (typeof body.message === "string" && body.message.length > 0) {
        return body.message;
      }
    } catch {
      // Corps non JSON : on retombe sur le message générique.
    }
  }
  if (error instanceof Error && error.message.length > 0) {
    return error.message;
  }
  return "Service de paiement indisponible";
}

/**
 * Demande l'ouverture d'un paiement mobile. Le serveur seul décide du statut ;
 * un retour d'écran ou une redirection ne vaut jamais confirmation.
 */
export async function initiateMobilePayment(params: {
  orderId: string;
  phone: string;
}): Promise<MobilePaymentInitiation> {
  if (isMockMode) {
    throw new Error(
      "Backend non configuré : le paiement mobile est indisponible.",
    );
  }

  const { data, error } = await supabase.functions.invoke("initiate-payment", {
    body: params,
  });

  if (error) throw new Error(await readFunctionError(error));

  const payload = data as Partial<MobilePaymentInitiation> | null;
  if (!payload || typeof payload.paymentId !== "string") {
    throw new Error("Réponse de paiement invalide.");
  }

  return {
    configured: payload.configured === true,
    paymentId: payload.paymentId,
    status: (payload.status as PaymentStatus) ?? "requires_action",
    amountGnf: Number(payload.amountGnf ?? 0),
    receiptCode: payload.receiptCode ?? null,
    paymentUrl: payload.paymentUrl ?? null,
    message: payload.message,
  };
}

export async function checkPaymentStatus(paymentId: string): Promise<{
  status: PaymentStatus;
  paidAt?: string;
  reference?: string | null;
}> {
  if (isMockMode) throw new Error("Backend non configuré.");

  const { data, error } = await (
    await from("payments")
  )
    .select("status, paid_at, external_reference")
    .eq("id", paymentId)
    .single();

  if (error) throw error;
  return {
    status: data.status as PaymentStatus,
    paidAt: data.paid_at ?? undefined,
    reference: data.external_reference ?? null,
  };
}

// ============================================================================
// Receipts
// ============================================================================

export interface ReceiptLine {
  product_id: string;
  name: string;
  sku: string | null;
  unit_price_gnf: number;
  quantity: number;
  line_total_gnf: number;
}

export interface OrderReceipt {
  version: number;
  order_id: string;
  order_status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  subtotal_gnf: number;
  delivery_fee_gnf: number;
  payment_fee_gnf: number;
  total_gnf: number;
  created_at: string;
  delivery_address: {
    commune?: string;
    quartier?: string;
    phone?: string;
  } | null;
  store: {
    id: string;
    name: string;
    phone: string;
    commune: string;
  } | null;
  items: ReceiptLine[];
  receipt_code: string | null;
  receipt_issued_at: string | null;
  paid_at: string | null;
  provider_reference: string | null;
  provider_status: string | null;
}

function readReceiptPayload(data: unknown): OrderReceipt {
  const payload = data as { receipt?: unknown } | null;
  const receipt = payload?.receipt;

  if (!receipt || typeof receipt !== "object") {
    throw new Error("Reçu indisponible.");
  }

  return receipt as OrderReceipt;
}

export async function fetchOrderReceipt(
  orderId: string,
): Promise<OrderReceipt> {
  if (isMockMode) throw new Error("Backend non configuré.");

  const { data, error } = await supabase.rpc("get_order_receipt", {
    p_order_id: orderId,
  });

  if (error) throw error;
  return readReceiptPayload(data);
}

export async function verifyReceiptCode(code: string): Promise<OrderReceipt> {
  if (isMockMode) throw new Error("Backend non configuré.");

  const { data, error } = await supabase.rpc("verify_receipt_code", {
    p_code: code,
  });

  if (error) throw error;
  return readReceiptPayload(data);
}

/**
 * Décode une photo de reçu côté serveur (Edge Function). Le reçu renvoyé est
 * déjà filtré par les droits de l'utilisateur.
 */
export async function decodeReceiptPhoto(params: {
  imageBase64: string;
  mimeType: string;
}): Promise<OrderReceipt> {
  if (isMockMode) throw new Error("Backend non configuré.");

  const { data, error } = await supabase.functions.invoke("decode-receipt", {
    body: params,
  });

  if (error) throw new Error(await readFunctionError(error));
  return readReceiptPayload(data);
}

// ============================================================================
// Notifications
// ============================================================================

export async function fetchNotifications(params?: {
  unreadOnly?: boolean;
  limit?: number;
}): Promise<
  Array<{
    id: string;
    title: string;
    body: string;
    data: Record<string, unknown>;
    read: boolean;
    created_at: string;
  }>
> {
  if (isMockMode) return [];

  let query = (await from("notifications"))
    .select("*")
    .order("created_at", { ascending: false });

  if (params?.unreadOnly) query = query.eq("read", false);
  if (params?.limit) query = query.limit(params.limit);

  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((n) => ({
    id: n.id,
    title: n.title,
    body: n.body,
    data: n.data as Record<string, unknown>,
    read: n.read,
    created_at: n.created_at,
  }));
}

export async function markNotificationRead(id: string): Promise<void> {
  if (isMockMode) return;

  const { error } = await (
    await from("notifications")
  )
    .update({ read: true })
    .eq("id", id);

  if (error) throw error;
}

export async function registerPushToken(
  token: string,
  platform: "ios" | "android" | "web",
): Promise<void> {
  if (isMockMode) return;

  const { error } = await (
    await from("push_tokens")
  ).upsert({ token, platform, updated_at: new Date().toISOString() });

  if (error) throw error;
}

// ============================================================================
// Search
// ============================================================================

export async function searchProducts(query: string): Promise<Product[]> {
  if (isMockMode)
    return MOCK_PRODUCTS.filter((p) =>
      p.name.toLowerCase().includes(query.toLowerCase()),
    );

  const { data, error } = await (
    await from("products")
  )
    .select("*")
    .eq("status", "active")
    .or(`name.ilike.%${query}%,description.ilike.%${query}%`)
    .limit(20);

  if (error) throw error;
  return (data ?? []).map(mapProduct);
}

export async function searchStores(query: string): Promise<Store[]> {
  if (isMockMode)
    return [MOCK_STORE].filter((s) =>
      s.name.toLowerCase().includes(query.toLowerCase()),
    );

  const { data, error } = await (
    await from("stores")
  )
    .select("*")
    .eq("status", "active")
    .ilike("name", `%${query}%`)
    .limit(20);

  if (error) throw error;
  return (data ?? []).map(mapStore);
}
