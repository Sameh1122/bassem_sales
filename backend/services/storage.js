import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import {
  isCloudStorageConfigured,
  fetchDatabaseFromBlob,
  saveDatabaseToBlob,
  getLastCloudSyncTime
} from '../cloud_storage.js';

export { isCloudStorageConfigured, saveDatabaseToBlob, getLastCloudSyncTime };

export const DEFAULT_USERS = [
  {
    id: 0,
    email: 'owner@sales.com',
    username: 'owner',
    name: 'System Owner',
    role: 'owner',
    active: true,
    branch: null,
    agent_id: null,
    supervised_agent_ids: [],
    salt: '9aa5135892163d09db25a2fe3d136610',
    password_hash: 'dc96b38e73feef9c390e3e7080c5d83c5581fdc61b9fcb50df2318d049dda6083336e5ffe8e6b56ea1b966337720dea8e2787d8a6141fd9ea92128be2cf7d9eb',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  },
  {
    id: 1,
    email: 'admin@sales.com',
    username: 'admin',
    name: 'System Administrator',
    role: 'admin',
    active: true,
    branch: null,
    agent_id: null,
    supervised_agent_ids: [],
    salt: '1f9deb23e4a9e7bcf5ca03ccfc8c0d26',
    password_hash: 'd3a3182db515d8fa9ae1038adbfab10ccc141f00ef5ac7afcf15565ccf90b4cf937964a90ba9a7004f6c4f03c033669cfee76391b0dda65e3a1fe2f86c2aac07',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  },
  {
    id: 2,
    email: 'omnia@sales.com',
    username: 'omnia',
    name: 'أمنية',
    role: 'agent',
    active: true,
    branch: 'CE',
    agent_id: 1,
    supervised_agent_ids: [],
    salt: '66f2a51f2e3b6561849c34edfe35ada0',
    password_hash: 'b53bd15e04d46227401883ddd7b6d8a2dcaf5616a0fe9ad5acf31d95246702816b9ab95b9acc8b687e33f22ddeea1588b2aef7ee61fe4f5fc48f480408f44304',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  },
  {
    id: 3,
    email: 'mina@sales.com',
    username: 'mina',
    name: 'مينا',
    role: 'agent',
    active: true,
    branch: 'CE',
    agent_id: 2,
    supervised_agent_ids: [],
    salt: '03e9fdeae99fe36067782642b2b02fad',
    password_hash: 'fd35adf2b0f09b8c1ad3442e546bb4cbe3a7a93e7536c657ea2728d928844106825905cfbc0b692872446f0440bd26080b82ee4179c4b1dcb4113a213d7362e9',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  },
  {
    id: 4,
    email: 'supervisor@sales.com',
    username: 'supervisor',
    name: 'Branch Supervisor',
    role: 'supervisor',
    active: true,
    agent_id: null,
    branch: 'CE',
    supervised_agent_ids: [1, 2],
    salt: 'fd7107f0476e9ae6ddd21815416cda6f',
    password_hash: '53d60ec51a217ff5cf67cbeaaa83a201af75496676dc7e2d7234bef32cf4a1375ef047928cba7f5b599f6caaf2b509bc0be5335da322abba4a99a75f2443269c',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  },
  {
    id: 5,
    email: 'tech@sales.com',
    username: 'tech',
    name: 'Field Technician',
    role: 'technician',
    active: true,
    agent_id: null,
    branch: null,
    supervised_agent_ids: [],
    salt: '7fe859f5676213620270b0de690d26bf',
    password_hash: 'b0f7b7c37e4eeb89ea93bb2b8dfcc4ad70d3b6e7f57b4e46ff2b041f0fc2a176decaa27bfb9ca8afca949af2af65cfa237366aa9bd0446f66a14f95422c81512',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  }
];

export const DEFAULT_AGENTS = [
  { id: 1, name: 'أمنية', area: 'مصر الجديدة', phone: '+20 100 000 0000', email: 'omnia@sales.com', login_email: 'omnia@sales.com', created_at: new Date().toISOString() },
  { id: 2, name: 'مينا', area: 'مدينة نصر', phone: '+20 101 000 0000', email: 'mina@sales.com', login_email: 'mina@sales.com', created_at: new Date().toISOString() }
];

export const DEFAULT_COLUMNS = [
  { id: 1, key_name: 'Branch', display_label: 'Branch', data_type: 'string', is_required: 0, is_active: 1, display_order: 1 },
  { id: 2, key_name: 'Received Date', display_label: 'Received Date', data_type: 'date', is_required: 0, is_active: 1, display_order: 2 },
  { id: 3, key_name: 'Chiller Type', display_label: 'Chiller Type', data_type: 'string', is_required: 0, is_active: 1, display_order: 3 },
  { id: 4, key_name: 'Chiller Configuration', display_label: 'Chiller Configuration', data_type: 'string', is_required: 0, is_active: 1, display_order: 4 },
  { id: 5, key_name: 'Chiller Code', display_label: 'Chiller Code', data_type: 'string', is_required: 1, is_active: 1, display_order: 5 },
  { id: 6, key_name: 'Chiller Status', display_label: 'Chiller Status', data_type: 'string', is_required: 0, is_active: 1, display_order: 6 },
  { id: 7, key_name: 'Condiiton', display_label: 'Condition', data_type: 'string', is_required: 0, is_active: 1, display_order: 7 },
  { id: 8, key_name: 'Action Date', display_label: 'Action Date', data_type: 'date', is_required: 0, is_active: 1, display_order: 8 },
  { id: 9, key_name: 'Serial Number', display_label: 'Serial Number', data_type: 'string', is_required: 0, is_active: 1, display_order: 9 },
  { id: 10, key_name: 'Longitude', display_label: 'Longitude', data_type: 'coords', is_required: 1, is_active: 1, display_order: 10 },
  { id: 11, key_name: 'Latitude', display_label: 'Latitude', data_type: 'coords', is_required: 1, is_active: 1, display_order: 11 },
  { id: 12, key_name: 'Truck Code', display_label: 'Truck Code', data_type: 'string', is_required: 0, is_active: 1, display_order: 12 },
  { id: 13, key_name: 'SR Name', display_label: 'SR Name', data_type: 'string', is_required: 0, is_active: 1, display_order: 13 },
  { id: 14, key_name: 'SSV Name', display_label: 'SSV Name', data_type: 'string', is_required: 0, is_active: 1, display_order: 14 },
  { id: 15, key_name: 'Customer Type', display_label: 'Customer Type', data_type: 'string', is_required: 1, is_active: 1, display_order: 15 },
  { id: 16, key_name: 'Visit Day', display_label: 'Visit Day', data_type: 'string', is_required: 0, is_active: 1, display_order: 16 },
  { id: 17, key_name: 'Customer Code', display_label: 'Customer Code', data_type: 'string', is_required: 0, is_active: 1, display_order: 17 },
  { id: 18, key_name: 'Customer Name', display_label: 'Customer Name', data_type: 'string', is_required: 0, is_active: 1, display_order: 18 },
  { id: 19, key_name: 'Customer Address', display_label: 'Customer Address', data_type: 'string', is_required: 0, is_active: 1, display_order: 19 },
  { id: 20, key_name: 'Mobile Number', display_label: 'Mobile Number', data_type: 'string', is_required: 0, is_active: 1, display_order: 20 },
  { id: 21, key_name: 'Jan 2026 Invoice', display_label: 'Jan 2026 Invoice', data_type: 'number', is_required: 0, is_active: 1, display_order: 21 },
  { id: 22, key_name: 'Feb 2026 Invoice', display_label: 'Feb 2026 Invoice', data_type: 'number', is_required: 0, is_active: 1, display_order: 22 },
  { id: 23, key_name: 'Mar 2026 Invoice', display_label: 'Mar 2026 Invoice', data_type: 'number', is_required: 0, is_active: 1, display_order: 23 },
  { id: 24, key_name: 'Apr 2026 Invoice', display_label: 'Apr 2026 Invoice', data_type: 'number', is_required: 0, is_active: 1, display_order: 24 },
  { id: 25, key_name: 'May 2026 Invoice', display_label: 'May 2026 Invoice', data_type: 'number', is_required: 0, is_active: 1, display_order: 25 },
  { id: 26, key_name: 'June 2026 Invoice', display_label: 'June 2026 Invoice', data_type: 'number', is_required: 0, is_active: 1, display_order: 26 },
  { id: 27, key_name: 'July 2026 Invoice', display_label: 'July 2026 Invoice', data_type: 'number', is_required: 0, is_active: 1, display_order: 27 },
  { id: 28, key_name: 'Aug 2026 Invoice', display_label: 'Aug 2026 Invoice', data_type: 'number', is_required: 0, is_active: 1, display_order: 28 },
  { id: 29, key_name: 'Sep 2026 Invoice', display_label: 'Sep 2026 Invoice', data_type: 'number', is_required: 0, is_active: 1, display_order: 29 },
  { id: 30, key_name: 'Oct 2026 Invoice', display_label: 'Oct 2026 Invoice', data_type: 'number', is_required: 0, is_active: 1, display_order: 30 },
  { id: 31, key_name: 'Nov 2026 Invoice', display_label: 'Nov 2026 Invoice', data_type: 'number', is_required: 0, is_active: 1, display_order: 31 },
  { id: 32, key_name: 'Dec 2026 Invoice', display_label: 'Dec 2026 Invoice', data_type: 'number', is_required: 0, is_active: 1, display_order: 32 },
  { id: 33, key_name: 'YTD', display_label: 'YTD', data_type: 'number', is_required: 0, is_active: 1, display_order: 33 },
  { id: 34, key_name: 'Average / Month', display_label: 'Average / Month', data_type: 'number', is_required: 0, is_active: 1, display_order: 34 },
  { id: 35, key_name: 'Month Ach. Status', display_label: 'Efficiency (Month Ach. Status)', data_type: 'string', is_required: 1, is_active: 1, display_order: 35 },
  { id: 36, key_name: 'Notes', display_label: 'Notes', data_type: 'string', is_required: 0, is_active: 1, display_order: 36 }
];

export const DEFAULT_FORMS = [
  {
    id: 1,
    title: 'Chiller Operational & Hygiene Audit',
    description: 'Standard inspection form for field visit verification, temperature audit, cleanliness check, and photo attachments.',
    assigned_agent_ids: [],
    is_active: 1,
    created_at: new Date().toISOString(),
    fields: [
      {
        id: 'f_cleanliness',
        label: 'Chiller Cleanliness & Hygiene',
        type: 'choose',
        required: true,
        placeholder: '',
        options: ['Clean & Sanitized', 'Acceptable / Minor Dust', 'Needs Urgent Deep Clean', 'Severely Dirty']
      },
      {
        id: 'f_temp',
        label: 'Operating Temperature (°C)',
        type: 'text',
        required: true,
        placeholder: 'e.g. 4.0',
        options: []
      },
      {
        id: 'f_branding',
        label: 'Brand Sticker & Asset Branding Visibility',
        type: 'choose',
        required: true,
        placeholder: '',
        options: ['100% Intact & Clear', 'Peeling / Damaged', 'Covered by Competitive Stock', 'Missing Logos']
      },
      {
        id: 'f_stock_level',
        label: 'Chiller Stock Fill Level',
        type: 'choose',
        required: false,
        placeholder: '',
        options: ['Full (80-100%)', 'Moderate (40-79%)', 'Low (10-39%)', 'Empty (<10%)']
      },
      {
        id: 'f_notes',
        label: 'Merchant Notes & Customer Feedback',
        type: 'text',
        required: false,
        placeholder: 'Enter merchant feedback or maintenance alerts...',
        options: []
      },
      {
        id: 'f_photos',
        label: 'Chiller & Store Front Photos',
        type: 'attachments',
        required: true,
        placeholder: '',
        options: []
      }
    ]
  }
];

export const DEFAULT_COUNTRY_PROFILES = [
  {
    code: 'EG',
    name: 'Egypt',
    nameAr: 'مصر',
    currency: 'EGP',
    symbol: 'E£',
    fxToUsd: 49.5,
    fxToEgp: 1.0,
    vatRate: 14,
    workweek: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'],
    locale: 'ar-EG',
    isActive: true
  },
  {
    code: 'SA',
    name: 'Saudi Arabia',
    nameAr: 'المملكة العربية السعودية',
    currency: 'SAR',
    symbol: 'SAR',
    fxToUsd: 3.75,
    fxToEgp: 13.2,
    vatRate: 15,
    workweek: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu'],
    locale: 'ar-SA',
    isActive: false
  },
  {
    code: 'AE',
    name: 'United Arab Emirates',
    nameAr: 'الإمارات العربية المتحدة',
    currency: 'AED',
    symbol: 'AED',
    fxToUsd: 3.6725,
    fxToEgp: 13.48,
    vatRate: 5,
    workweek: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    locale: 'ar-AE',
    isActive: false
  },
  {
    code: 'US',
    name: 'United States',
    nameAr: 'الولايات المتحدة',
    currency: 'USD',
    symbol: '$',
    fxToUsd: 1.0,
    fxToEgp: 49.5,
    vatRate: 0,
    workweek: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    locale: 'en-US',
    isActive: false
  }
];

export const DEFAULT_TENANTS = [
  {
    id: 'tenant_bassem_eg',
    code: 'bassem-eg',
    name: 'Bassem FMCG Egypt',
    plan: 'enterprise',
    status: 'active',
    countryCode: 'EG',
    currency: 'EGP',
    rlsEnabled: true,
    createdAt: '2026-01-01T00:00:00.000Z'
  }
];

export const DEFAULT_SKU_MASTER = [
  {
    id: 'sku_001',
    skuCode: 'BEV-COLA-330',
    name: 'Bassem Cola Can 330ml',
    nameEn: 'Bassem Cola Can 330ml',
    nameAr: 'باسم كولا كان 330 مل',
    category: 'CSD',
    brand: 'Bassem Cola',
    barcode: '6221001000011',
    baseUom: 'piece',
    uomConversions: { piece: 1, pack: 6, case: 24 },
    unitCost: 8.50,
    baseListPrice: 12.00,
    vatRatePct: 14,
    shelfLifeDays: 365,
    isMustStock: true,
    active: true,
    isActive: true,
    updatedAt: '2026-12-01T00:00:00.000Z'
  },
  {
    id: 'sku_002',
    skuCode: 'BEV-COLA-ZERO-330',
    name: 'Bassem Cola Zero Can 330ml',
    nameEn: 'Bassem Cola Zero Can 330ml',
    nameAr: 'باسم كولا زيرو كان 330 مل',
    category: 'CSD',
    brand: 'Bassem Cola',
    barcode: '6221001000028',
    baseUom: 'piece',
    uomConversions: { piece: 1, pack: 6, case: 24 },
    unitCost: 8.80,
    baseListPrice: 12.50,
    vatRatePct: 14,
    shelfLifeDays: 365,
    isMustStock: true,
    active: true,
    isActive: true,
    updatedAt: '2026-12-01T00:00:00.000Z'
  },
  {
    id: 'sku_003',
    skuCode: 'BEV-ORANGE-1L',
    name: 'Bassem Citrus Orange 1L PET',
    nameEn: 'Bassem Citrus Orange 1L PET',
    nameAr: 'باسم برتقال 1 لتر',
    category: 'CSD',
    brand: 'Bassem Citrus',
    barcode: '6221001000035',
    baseUom: 'piece',
    uomConversions: { piece: 1, pack: 6, case: 24 },
    unitCost: 14.00,
    baseListPrice: 20.00,
    vatRatePct: 14,
    shelfLifeDays: 270,
    isMustStock: true,
    active: true,
    isActive: true,
    updatedAt: '2026-12-01T00:00:00.000Z'
  },
  {
    id: 'sku_004',
    skuCode: 'BEV-LEMON-500',
    name: 'Bassem Lemon Mint 500ml',
    nameEn: 'Bassem Lemon Mint 500ml',
    nameAr: 'باسم ليمون نعناع 500 مل',
    category: 'CSD',
    brand: 'Bassem Citrus',
    barcode: '6221001000042',
    baseUom: 'piece',
    uomConversions: { piece: 1, pack: 6, case: 24 },
    unitCost: 9.50,
    baseListPrice: 13.50,
    vatRatePct: 14,
    shelfLifeDays: 270,
    isMustStock: false,
    active: true,
    isActive: true,
    updatedAt: '2026-12-01T00:00:00.000Z'
  },
  {
    id: 'sku_005',
    skuCode: 'BEV-WATER-600',
    name: 'Nile Pure Mineral Water 600ml',
    nameEn: 'Nile Pure Mineral Water 600ml',
    nameAr: 'مياه نايل بيور 600 مل',
    category: 'Water',
    brand: 'Nile Pure',
    barcode: '6221001000059',
    baseUom: 'piece',
    uomConversions: { piece: 1, pack: 6, case: 24 },
    unitCost: 3.20,
    baseListPrice: 5.00,
    vatRatePct: 14,
    shelfLifeDays: 365,
    isMustStock: true,
    active: true,
    isActive: true,
    updatedAt: '2026-12-01T00:00:00.000Z'
  },
  {
    id: 'sku_006',
    skuCode: 'JUI-MANGO-250',
    name: 'Delta Fresh Mango Nectar 250ml',
    nameEn: 'Delta Fresh Mango Nectar 250ml',
    nameAr: 'دلتا فريش عصير مانجو 250 مل',
    category: 'Juice',
    brand: 'Delta Fresh',
    barcode: '6221001000066',
    baseUom: 'piece',
    uomConversions: { piece: 1, pack: 6, case: 24 },
    unitCost: 7.00,
    baseListPrice: 10.50,
    vatRatePct: 14,
    shelfLifeDays: 180,
    isMustStock: true,
    active: true,
    isActive: true,
    updatedAt: '2026-12-01T00:00:00.000Z'
  },
  {
    id: 'sku_007',
    skuCode: 'DAI-MILK-1L',
    name: 'Delta Full Cream UHT Milk 1L',
    nameEn: 'Delta Full Cream UHT Milk 1L',
    nameAr: 'حليب دلتا كامل الدسم 1 لتر',
    category: 'Dairy',
    brand: 'Delta Dairy',
    barcode: '6221001000073',
    baseUom: 'piece',
    uomConversions: { piece: 1, pack: 6, case: 24 },
    unitCost: 24.00,
    baseListPrice: 34.00,
    vatRatePct: 14,
    shelfLifeDays: 180,
    isMustStock: true,
    active: true,
    isActive: true,
    updatedAt: '2026-12-01T00:00:00.000Z'
  },
  {
    id: 'sku_008',
    skuCode: 'DAI-YOGURT-170',
    name: 'Delta Natural Yogurt Cup 170g',
    nameEn: 'Delta Natural Yogurt Cup 170g',
    nameAr: 'زبادي دلتا طبيعي 170 جم',
    category: 'Dairy',
    brand: 'Delta Dairy',
    barcode: '6221001000080',
    baseUom: 'piece',
    uomConversions: { piece: 1, pack: 6, case: 24 },
    unitCost: 6.50,
    baseListPrice: 9.50,
    vatRatePct: 14,
    shelfLifeDays: 21,
    isMustStock: false,
    active: true,
    isActive: true,
    updatedAt: '2026-12-01T00:00:00.000Z'
  }
];

function _buildChannelPriceItems(multiplier) {
  return DEFAULT_SKU_MASTER.map(sku => {
    const piecePrice = Math.round(sku.baseListPrice * multiplier * 100) / 100;
    const packPrice = Math.round(piecePrice * sku.uomConversions.pack * 0.98 * 100) / 100;
    const casePrice = Math.round(piecePrice * sku.uomConversions.case * 0.95 * 100) / 100;
    return {
      skuCode: sku.skuCode,
      piecePrice,
      packPrice,
      casePrice,
      uom: 'case',
      listPrice: casePrice,
      minOrderQty: 1,
      maxDiscountPct: 15
    };
  });
}

export const DEFAULT_CHANNEL_PRICE_LISTS = [
  {
    id: 'pl_traditional_trade_eg',
    name: 'Traditional Trade — Egypt Standard',
    channel: 'traditional_trade',
    branch: 'ALL',
    currency: 'EGP',
    paymentTermsDays: 14,
    effectiveFrom: '2026-01-01',
    effectiveTo: '2027-12-31',
    priority: 10,
    active: true,
    isActive: true,
    items: _buildChannelPriceItems(1.0),
    updatedAt: '2026-12-01T00:00:00.000Z'
  },
  {
    id: 'pl_modern_trade_eg',
    name: 'Modern Trade — Hypermarkets & Chains',
    channel: 'modern_trade',
    branch: 'ALL',
    currency: 'EGP',
    paymentTermsDays: 45,
    effectiveFrom: '2026-01-01',
    effectiveTo: '2027-12-31',
    priority: 20,
    active: true,
    isActive: true,
    items: _buildChannelPriceItems(0.94),
    updatedAt: '2026-12-01T00:00:00.000Z'
  },
  {
    id: 'pl_horeca_eg',
    name: 'HORECA — Hotels, Restaurants & Cafes',
    channel: 'horeca',
    branch: 'ALL',
    currency: 'EGP',
    paymentTermsDays: 30,
    effectiveFrom: '2026-01-01',
    effectiveTo: '2027-12-31',
    priority: 15,
    active: true,
    isActive: true,
    items: _buildChannelPriceItems(1.05),
    updatedAt: '2026-12-01T00:00:00.000Z'
  },
  {
    id: 'pl_wholesale_eg',
    name: 'Wholesale — Bulk Distributors',
    channel: 'wholesale',
    branch: 'ALL',
    currency: 'EGP',
    paymentTermsDays: 7,
    effectiveFrom: '2026-01-01',
    effectiveTo: '2027-12-31',
    priority: 15,
    active: true,
    isActive: true,
    items: _buildChannelPriceItems(0.88),
    updatedAt: '2026-12-01T00:00:00.000Z'
  }
];

export const PERMISSION_ACTIONS = ['view', 'create', 'edit', 'approve', 'delete', 'export'];

export const VALID_ROLES = [
  'owner',
  'admin',
  'regional_manager',
  'supervisor',
  'agent',
  'technician'
];

export const ROLE_METADATA = [
  { key: 'owner', label: 'System Owner', tier: 1, description: 'Full platform ownership, immutable IAM & audit governance' },
  { key: 'admin', label: 'Administrator', tier: 2, description: 'Full operational administration, user management & system settings' },
  { key: 'regional_manager', label: 'Regional Manager', tier: 2, description: 'Multi-branch executive oversight, user provisioning & KPI approvals' },
  { key: 'supervisor', label: 'Branch Supervisor', tier: 3, description: 'Branch-scoped team operations, audit reviews & workflow approvals' },
  { key: 'agent', label: 'Field Sales Rep', tier: 4, description: 'Territory visits, audits, order capture & customer collections' },
  { key: 'technician', label: 'Maintenance Technician', tier: 5, description: 'SLA maintenance tickets, chiller condition updates, van parts & IoT alerts' }
];

export const PERMISSION_MODULES = [
  { key: 'dashboard', label: 'Executive & Role Dashboard', category: 'Core' },
  { key: 'map', label: 'Geospatial Chiller Map', category: 'Core' },
  { key: 'uploads', label: 'Excel / CSV Data Uploads', category: 'Data' },
  { key: 'territory', label: 'Territory & Rebalancing', category: 'Operations' },
  { key: 'agents', label: 'Field Reps & Roster', category: 'Operations' },
  { key: 'data_table', label: 'Master Data Table', category: 'Data' },
  { key: 'forms', label: 'Audit Forms & Responses', category: 'Field' },
  { key: 'tickets', label: 'Maintenance & SLA Tickets', category: 'Service' },
  { key: 'bi_analytics', label: 'BI Analytics & Heatmaps', category: 'Intelligence' },
  { key: 'datalake', label: 'Medallion Data Lakehouse', category: 'Intelligence' },
  { key: 'workforce_orders', label: 'Workforce Shifts & Orders', category: 'Field' },
  { key: 'workflows_procurement', label: 'Approvals & Procurement', category: 'Governance' },
  { key: 'copilot_messaging', label: 'AI Copilot & Messaging', category: 'Intelligence' },
  { key: 'inventory', label: 'Parts & Van Inventory', category: 'Service' },
  { key: 'finance_credit', label: 'Credit & Collections', category: 'Finance' },
  { key: 'promotions', label: 'Trade Promotions & Schemes', category: 'Commercial' },
  { key: 'churn_iot', label: 'Churn Playbooks & IoT Telemetry', category: 'Intelligence' },
  { key: 'localization_reports', label: 'Localization & Scheduled Reports', category: 'Reporting' },
  { key: 'enterprise_saas', label: 'Enterprise Multi-Tenant & SSO', category: 'Governance' },
  { key: 'user_admin', label: 'Users, Roles & Permission Matrix', category: 'Governance' }
];

function _perm(view, create, edit, approve, del, exp) {
  return {
    view: Boolean(view),
    create: Boolean(create),
    edit: Boolean(edit),
    approve: Boolean(approve),
    delete: Boolean(del),
    export: Boolean(exp)
  };
}

function _allTrue() {
  return _perm(1, 1, 1, 1, 1, 1);
}

function _none() {
  return _perm(0, 0, 0, 0, 0, 0);
}

function _buildOwnerPermissions() {
  const map = {};
  for (const m of PERMISSION_MODULES) {
    map[m.key] = _allTrue();
  }
  return map;
}

export const DEFAULT_ROLE_PERMISSIONS = {
  owner: _buildOwnerPermissions(),
  admin: {
    dashboard: _allTrue(),
    map: _allTrue(),
    uploads: _allTrue(),
    territory: _allTrue(),
    agents: _allTrue(),
    data_table: _allTrue(),
    forms: _allTrue(),
    tickets: _allTrue(),
    bi_analytics: _allTrue(),
    datalake: _allTrue(),
    workforce_orders: _allTrue(),
    workflows_procurement: _allTrue(),
    copilot_messaging: _allTrue(),
    inventory: _allTrue(),
    finance_credit: _allTrue(),
    promotions: _allTrue(),
    churn_iot: _allTrue(),
    localization_reports: _allTrue(),
    enterprise_saas: _perm(1, 1, 1, 1, 0, 1),
    user_admin: _perm(1, 1, 1, 1, 1, 1)
  },
  regional_manager: {
    dashboard: _allTrue(),
    map: _allTrue(),
    uploads: _perm(1, 1, 1, 1, 0, 1),
    territory: _allTrue(),
    agents: _allTrue(),
    data_table: _allTrue(),
    forms: _allTrue(),
    tickets: _allTrue(),
    bi_analytics: _allTrue(),
    datalake: _perm(1, 1, 0, 0, 0, 1),
    workforce_orders: _allTrue(),
    workflows_procurement: _allTrue(),
    copilot_messaging: _allTrue(),
    inventory: _allTrue(),
    finance_credit: _allTrue(),
    promotions: _allTrue(),
    churn_iot: _allTrue(),
    localization_reports: _allTrue(),
    enterprise_saas: _perm(1, 0, 0, 0, 0, 1),
    user_admin: _perm(1, 1, 1, 1, 1, 1)
  },
  supervisor: {
    dashboard: _perm(1, 0, 0, 0, 0, 1),
    map: _perm(1, 0, 1, 0, 0, 1),
    uploads: _perm(1, 0, 0, 0, 0, 0),
    territory: _perm(1, 1, 1, 1, 0, 1),
    agents: _perm(1, 0, 1, 0, 0, 1),
    data_table: _perm(1, 0, 1, 0, 0, 1),
    forms: _perm(1, 1, 1, 1, 0, 1),
    tickets: _perm(1, 1, 1, 1, 0, 1),
    bi_analytics: _perm(1, 0, 0, 0, 0, 1),
    datalake: _perm(1, 0, 0, 0, 0, 0),
    workforce_orders: _perm(1, 1, 1, 1, 0, 1),
    workflows_procurement: _perm(1, 1, 1, 1, 0, 1),
    copilot_messaging: _perm(1, 1, 0, 0, 0, 0),
    inventory: _perm(1, 1, 1, 1, 0, 1),
    finance_credit: _perm(1, 1, 1, 1, 0, 1),
    promotions: _perm(1, 0, 0, 1, 0, 1),
    churn_iot: _perm(1, 1, 1, 0, 0, 1),
    localization_reports: _perm(1, 1, 0, 0, 0, 1),
    enterprise_saas: _none(),
    user_admin: _none()
  },
  agent: {
    dashboard: _perm(1, 0, 0, 0, 0, 0),
    map: _perm(1, 0, 0, 0, 0, 0),
    uploads: _none(),
    territory: _perm(1, 0, 0, 0, 0, 0),
    agents: _none(),
    data_table: _perm(1, 0, 0, 0, 0, 0),
    forms: _perm(1, 1, 0, 0, 0, 0),
    tickets: _perm(1, 1, 0, 0, 0, 0),
    bi_analytics: _none(),
    datalake: _none(),
    workforce_orders: _perm(1, 1, 1, 0, 0, 0),
    workflows_procurement: _perm(1, 1, 0, 0, 0, 0),
    copilot_messaging: _perm(1, 1, 0, 0, 0, 0),
    inventory: _none(),
    finance_credit: _perm(1, 1, 0, 0, 0, 0),
    promotions: _perm(1, 0, 0, 0, 0, 0),
    churn_iot: _perm(1, 0, 0, 0, 0, 0),
    localization_reports: _perm(1, 0, 0, 0, 0, 0),
    enterprise_saas: _none(),
    user_admin: _none()
  },
  technician: {
    dashboard: _perm(1, 0, 0, 0, 0, 0),
    map: _perm(1, 0, 1, 0, 0, 0),
    uploads: _none(),
    territory: _none(),
    agents: _none(),
    data_table: _perm(1, 0, 1, 0, 0, 0),
    forms: _perm(1, 1, 1, 0, 0, 0),
    tickets: _perm(1, 1, 1, 0, 0, 0),
    bi_analytics: _none(),
    datalake: _none(),
    workforce_orders: _perm(1, 1, 0, 0, 0, 0),
    workflows_procurement: _perm(1, 1, 0, 0, 0, 0),
    copilot_messaging: _perm(1, 1, 0, 0, 0, 0),
    inventory: _perm(1, 1, 1, 0, 0, 0),
    finance_credit: _none(),
    promotions: _none(),
    churn_iot: _perm(1, 1, 1, 0, 0, 0),
    localization_reports: _none(),
    enterprise_saas: _none(),
    user_admin: _none()
  }
};

export function cloneDefaultRolePermissions() {
  return JSON.parse(JSON.stringify(DEFAULT_ROLE_PERMISSIONS));
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const DB_FILE = process.env.VERCEL ? '/tmp/chillers_db.json' : path.resolve(os.tmpdir(), 'chillers_db.json');

export function reconcileMasterDataset(store) {
  if (!store) return false;
  if (!Array.isArray(store.chillers)) store.chillers = [];
  if (!Array.isArray(store.history) || store.history.length === 0) return false;

  // Auto-restore if active chillers is unexpectedly small compared to history
  if (store.chillers.length < 500 && store.history.length >= 500) {
    console.log(`[MasterDataset] Reconciling active master dataset: current=${store.chillers.length}, history=${store.history.length}...`);
    const map = new Map();

    // 1. Rebuild from history in chronological order
    for (const item of store.history) {
      const code = (item.chiller_code || item.chillerCode || '').toString().trim();
      if (code) {
        map.set(code.toLowerCase(), { ...item });
      }
    }

    // 2. Overlay any active chillers that might have updates
    for (const item of store.chillers) {
      const code = (item.chiller_code || item.chillerCode || '').toString().trim();
      if (code) {
        map.set(code.toLowerCase(), { ...item });
      }
    }

    store.chillers = Array.from(map.values());
    console.log(`[MasterDataset] Reconciled master dataset with ${store.chillers.length} chillers.`);
    return true;
  }
  return false;
}

export function ensureSyncStoreFields(store) {
  if (!store || typeof store !== 'object') return store;
  if (!Array.isArray(store.idempotency_keys)) {
    store.idempotency_keys = [];
  }
  if (!Array.isArray(store.tickets)) {
    store.tickets = [];
  }
  if (!Array.isArray(store.webhooks)) {
    store.webhooks = [];
  }
  if (!Array.isArray(store.erp_sync_logs)) {
    store.erp_sync_logs = [];
  }
  if (!Array.isArray(store.lake_bronze)) {
    store.lake_bronze = [];
  }
  if (!store.commercial_policies || typeof store.commercial_policies !== 'object') {
    store.commercial_policies = {
      requireActiveShiftForOrders: false,
      eodCashToleranceEgp: 5,
      blockLoadoutOnUnresolvedEod: false,
      promoMarginFloorPct: 15,
      enforcePromoMarginFloor: false,
      modernTradeOffInvoiceRebatePct: 3.0
    };
  }
  if (!store.lake_silver || typeof store.lake_silver !== 'object') {
    store.lake_silver = {
      master_outlets: [],
      master_chillers: [],
      master_reps: [],
      lastMaterializedAt: null
    };
  } else {
    if (!Array.isArray(store.lake_silver.master_outlets)) store.lake_silver.master_outlets = [];
    if (!Array.isArray(store.lake_silver.master_chillers)) store.lake_silver.master_chillers = [];
    if (!Array.isArray(store.lake_silver.master_reps)) store.lake_silver.master_reps = [];
    if (store.lake_silver.lastMaterializedAt === undefined) store.lake_silver.lastMaterializedAt = null;
  }
  if (!store.lake_gold || typeof store.lake_gold !== 'object') {
    store.lake_gold = {
      gold_rep_productivity: [],
      gold_branch_performance: [],
      gold_asset_lifecycle: [],
      lastMaterializedAt: null
    };
  } else {
    if (!Array.isArray(store.lake_gold.gold_rep_productivity)) store.lake_gold.gold_rep_productivity = [];
    if (!Array.isArray(store.lake_gold.gold_branch_performance)) store.lake_gold.gold_branch_performance = [];
    if (!Array.isArray(store.lake_gold.gold_asset_lifecycle)) store.lake_gold.gold_asset_lifecycle = [];
    if (store.lake_gold.lastMaterializedAt === undefined) store.lake_gold.lastMaterializedAt = null;
  }
  if (!Array.isArray(store.shift_logs)) {
    store.shift_logs = Array.isArray(store.shifts) ? store.shifts : [];
  }
  if (!Array.isArray(store.shifts)) {
    store.shifts = store.shift_logs;
  }
  if (!Array.isArray(store.orders)) {
    store.orders = [];
  }
  if (!Array.isArray(store.coaching_notes)) {
    store.coaching_notes = [];
  }
  if (!Array.isArray(store.workflow_rules)) {
    store.workflow_rules = [];
  }
  if (!Array.isArray(store.approval_requests)) {
    store.approval_requests = [];
  }
  if (!Array.isArray(store.delegations)) {
    store.delegations = [];
  }
  if (!Array.isArray(store.procurement_requisitions)) {
    store.procurement_requisitions = [];
  }
  if (!Array.isArray(store.message_logs)) {
    store.message_logs = [];
  }
  if (!Array.isArray(store.alert_subscriptions)) {
    store.alert_subscriptions = [];
  }
  if (!Array.isArray(store.inventory_parts)) {
    store.inventory_parts = [];
  }
  if (!Array.isArray(store.warehouse_transfers)) {
    store.warehouse_transfers = [];
  }
  if (!Array.isArray(store.credit_accounts)) {
    store.credit_accounts = [];
  }
  if (!Array.isArray(store.collections)) {
    store.collections = [];
  }
  if (!Array.isArray(store.sku_master) || store.sku_master.length === 0) {
    store.sku_master = JSON.parse(JSON.stringify(DEFAULT_SKU_MASTER));
  }
  if (!Array.isArray(store.channel_price_lists) || store.channel_price_lists.length === 0) {
    store.channel_price_lists = JSON.parse(JSON.stringify(DEFAULT_CHANNEL_PRICE_LISTS));
  }
  if (!Array.isArray(store.invoices)) {
    store.invoices = [];
  }
  if (!Array.isArray(store.pdc_cheques)) {
    store.pdc_cheques = [];
  }
  if (!Array.isArray(store.pjp_beats)) {
    store.pjp_beats = [];
  }
  if (!Array.isArray(store.sales_targets)) {
    store.sales_targets = [];
  }
  if (!Array.isArray(store.no_order_logs)) {
    store.no_order_logs = [];
  }
  if (!Array.isArray(store.outlet_onboarding_requests)) {
    store.outlet_onboarding_requests = [];
  }
  if (!Array.isArray(store.van_loadouts)) {
    store.van_loadouts = [];
  }
  if (!store.van_stock || typeof store.van_stock !== 'object' || Array.isArray(store.van_stock)) {
    store.van_stock = {};
  }
  if (!Array.isArray(store.sales_returns)) {
    store.sales_returns = [];
  }
  if (!Array.isArray(store.eod_settlements)) {
    store.eod_settlements = [];
  }
  if (!Array.isArray(store.promotions)) {
    store.promotions = [];
  }
  if (!Array.isArray(store.iot_telemetry)) {
    store.iot_telemetry = [];
  }
  if (!Array.isArray(store.retention_playbooks)) {
    store.retention_playbooks = [];
  }
  if (!Array.isArray(store.country_profiles) || store.country_profiles.length === 0) {
    store.country_profiles = JSON.parse(JSON.stringify(DEFAULT_COUNTRY_PROFILES));
  }
  if (!Array.isArray(store.saved_reports)) {
    store.saved_reports = [];
  }
  if (!Array.isArray(store.report_schedules)) {
    store.report_schedules = [];
  }
  if (!Array.isArray(store.tenants) || store.tenants.length === 0) {
    store.tenants = JSON.parse(JSON.stringify(DEFAULT_TENANTS));
  }
  if (!Array.isArray(store.sso_configs)) {
    store.sso_configs = [];
  }
  if (!store.role_permissions || typeof store.role_permissions !== 'object' || Array.isArray(store.role_permissions)) {
    store.role_permissions = cloneDefaultRolePermissions();
  } else {
    const defaults = cloneDefaultRolePermissions();
    for (const role of VALID_ROLES) {
      if (!store.role_permissions[role] || typeof store.role_permissions[role] !== 'object') {
        store.role_permissions[role] = defaults[role];
      } else {
        for (const mod of PERMISSION_MODULES) {
          if (!store.role_permissions[role][mod.key] || typeof store.role_permissions[role][mod.key] !== 'object') {
            store.role_permissions[role][mod.key] = defaults[role][mod.key];
          } else {
            for (const act of PERMISSION_ACTIONS) {
              if (typeof store.role_permissions[role][mod.key][act] !== 'boolean') {
                store.role_permissions[role][mod.key][act] = Boolean(defaults[role][mod.key][act]);
              }
            }
          }
        }
      }
    }
    if (!Array.isArray(store.custom_roles)) store.custom_roles = [];
  }
  if (!Array.isArray(store.custom_roles)) store.custom_roles = [];
  if (Array.isArray(store.users)) {
    for (const u of store.users) {
      if (!u || typeof u !== 'object') continue;
      if (typeof u.active !== 'boolean') u.active = true;
      if (u.branch === undefined) u.branch = null;
      if (u.agent_id === undefined) u.agent_id = null;
      if (!Array.isArray(u.supervised_agent_ids)) {
        u.supervised_agent_ids = [];
      } else {
        u.supervised_agent_ids = u.supervised_agent_ids.map(Number).filter(n => !isNaN(n));
      }
      if (!u.updated_at) u.updated_at = u.created_at || new Date().toISOString();
    }
  }
  if (!store.tombstones || typeof store.tombstones !== 'object') {
    store.tombstones = { chillers: [], forms: [], assignments: [] };
  } else {
    if (!Array.isArray(store.tombstones.chillers)) store.tombstones.chillers = [];
    if (!Array.isArray(store.tombstones.forms)) store.tombstones.forms = [];
    if (!Array.isArray(store.tombstones.assignments)) store.tombstones.assignments = [];
  }
  return store;
}

export function loadDbStore() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const content = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(content);
      if (parsed && Array.isArray(parsed.chillers)) {
        if (!Array.isArray(parsed.users) || parsed.users.length === 0) {
          parsed.users = [...DEFAULT_USERS];
        } else {
          DEFAULT_USERS.forEach(defUser => {
            const exists = parsed.users.some(u => u.email && u.email.toLowerCase() === defUser.email.toLowerCase());
            if (!exists) {
              parsed.users.push({ ...defUser });
            }
          });
        }
        if (!Array.isArray(parsed.agents) || parsed.agents.length === 0) {
          parsed.agents = [...DEFAULT_AGENTS];
        }
        if (!Array.isArray(parsed.assignments)) {
          parsed.assignments = [];
        }
        if (!Array.isArray(parsed.forms) || parsed.forms.length === 0) {
          parsed.forms = JSON.parse(JSON.stringify(DEFAULT_FORMS));
        } else {
          parsed.forms.forEach(f => {
            if (Array.isArray(f.assigned_agent_ids)) {
              f.assigned_agent_ids = f.assigned_agent_ids.map(Number).filter(n => !isNaN(n));
            } else {
              f.assigned_agent_ids = [];
            }
          });
        }
        if (!Array.isArray(parsed.form_responses)) {
          parsed.form_responses = [];
        }
        if (!Array.isArray(parsed.tickets)) {
          parsed.tickets = [];
        }
        reconcileMasterDataset(parsed);
        ensureSyncStoreFields(parsed);
        return parsed;
      }
    }
  } catch (e) {
    console.warn('⚠️ Error reading persistent DB file:', e.message);
  }

  const store = {
    columns: [...DEFAULT_COLUMNS],
    batches: [],
    chillers: [],
    history: [],
    agents: [...DEFAULT_AGENTS],
    assignments: [],
    forms: JSON.parse(JSON.stringify(DEFAULT_FORMS)),
    form_responses: [],
    tickets: [],
    webhooks: [],
    erp_sync_logs: [],
    users: [...DEFAULT_USERS],
    idempotency_keys: [],
    lake_bronze: [],
    lake_silver: {
      master_outlets: [],
      master_chillers: [],
      master_reps: [],
      lastMaterializedAt: null
    },
    lake_gold: {
      gold_rep_productivity: [],
      gold_branch_performance: [],
      gold_asset_lifecycle: [],
      lastMaterializedAt: null
    },
    shift_logs: [],
    orders: [],
    coaching_notes: [],
    workflow_rules: [],
    approval_requests: [],
    delegations: [],
    procurement_requisitions: [],
    message_logs: [],
    alert_subscriptions: [],
    inventory_parts: [],
    warehouse_transfers: [],
    credit_accounts: [],
    collections: [],
    sku_master: JSON.parse(JSON.stringify(DEFAULT_SKU_MASTER)),
    channel_price_lists: JSON.parse(JSON.stringify(DEFAULT_CHANNEL_PRICE_LISTS)),
    invoices: [],
    pdc_cheques: [],
    pjp_beats: [],
    sales_targets: [],
    no_order_logs: [],
    outlet_onboarding_requests: [],
    van_loadouts: [],
    van_stock: {},
    sales_returns: [],
    eod_settlements: [],
    promotions: [],
    iot_telemetry: [],
    retention_playbooks: [],
    country_profiles: JSON.parse(JSON.stringify(DEFAULT_COUNTRY_PROFILES)),
    saved_reports: [],
    report_schedules: [],
    tenants: JSON.parse(JSON.stringify(DEFAULT_TENANTS)),
    sso_configs: [],
    custom_roles: [],
    role_permissions: cloneDefaultRolePermissions(),
    tombstones: { chillers: [], forms: [], assignments: [] }
  };

  try {
    const candidateSeedPaths = [
      path.join(__dirname, '..', 'seedData.json'),
      path.resolve('api/seedData.json'),
      path.resolve('seedData.json'),
      path.join(process.cwd(), 'api/seedData.json')
    ];
    const seedPath = candidateSeedPaths.find(p => fs.existsSync(p));
    if (seedPath) {
      console.log('📦 Loading seedData from:', seedPath);
      const seed = JSON.parse(fs.readFileSync(seedPath, 'utf8'));
      if (seed.columns && seed.columns.length > 0) store.columns = seed.columns;
      if (seed.batches && seed.batches.length > 0) store.batches = seed.batches;
      if (seed.chillers && seed.chillers.length > 0) store.chillers = seed.chillers;
      if (seed.history && seed.history.length > 0) store.history = seed.history;
      if (seed.assignments && seed.assignments.length > 0) store.assignments = seed.assignments;
      store.agents = [...DEFAULT_AGENTS];
      store.users = [...DEFAULT_USERS];
      console.log(`✅ Loaded ${store.chillers.length} initial chillers from seedData`);
    }
  } catch (err) {
    console.warn('⚠️ Could not load seedData:', err.message);
  }

  if (!Array.isArray(store.assignments)) {
    store.assignments = [];
  }

  if (!Array.isArray(store.forms) || store.forms.length === 0) {
    store.forms = JSON.parse(JSON.stringify(DEFAULT_FORMS));
  }
  if (!Array.isArray(store.form_responses)) {
    store.form_responses = [];
  }

  ensureSyncStoreFields(store);
  return store;
}

export const dbStore = loadDbStore();

let hasSyncedWithCloud = false;

export function getHasSyncedWithCloud() {
  return hasSyncedWithCloud;
}

export function setHasSyncedWithCloud(val) {
  hasSyncedWithCloud = Boolean(val);
}

export async function syncWithCloudStorage(force = false) {
  if (!isCloudStorageConfigured()) return;
  const now = Date.now();
  if (!force && hasSyncedWithCloud && (now - getLastCloudSyncTime() < 30000)) {
    return;
  }
  try {
    const cloudData = await fetchDatabaseFromBlob();
    if (cloudData && Array.isArray(cloudData.chillers)) {
      if (Array.isArray(cloudData.users)) {
        DEFAULT_USERS.forEach(defUser => {
          const exists = cloudData.users.some(u => u.email && u.email.toLowerCase() === defUser.email.toLowerCase());
          if (!exists) {
            cloudData.users.push({ ...defUser });
          }
        });
      }

      const needsSave = reconcileMasterDataset(cloudData);

      Object.assign(dbStore, cloudData);
      ensureSyncStoreFields(dbStore);
      hasSyncedWithCloud = true;

      if (needsSave) {
        console.log('[Auto-Recovery] Persisting reconciled master dataset to Blob...');
        try {
          await saveDatabaseToBlob(dbStore);
        } catch (saveErr) {
          console.warn('[Auto-Recovery] Notice saving to blob:', saveErr.message);
        }
      }

      try {
        fs.writeFileSync(DB_FILE, JSON.stringify(dbStore, null, 2), 'utf8');
      } catch (_) {}
    } else if (cloudData === null) {
      hasSyncedWithCloud = true;
    }
  } catch (err) {
    console.warn('[CloudStorage] Notice during syncWithCloudStorage:', err.message);
  }
}

export async function ensureFreshCloudSync() {
  if (isCloudStorageConfigured() && (!hasSyncedWithCloud || (Date.now() - getLastCloudSyncTime() > 30000))) {
    try {
      await syncWithCloudStorage();
    } catch (_) {}
  }
}

export function compactBronzeLedger(store, maxEvents = 1000) {
  if (!store || !Array.isArray(store.lake_bronze) || store.lake_bronze.length <= maxEvents) {
    return 0;
  }
  const overflowCount = store.lake_bronze.length - maxEvents;
  const evicted = store.lake_bronze.slice(0, overflowCount);
  store.lake_bronze = store.lake_bronze.slice(overflowCount);
  if (!store.lake_bronze_archive_summary || typeof store.lake_bronze_archive_summary !== 'object') {
    store.lake_bronze_archive_summary = { totalArchivedEvents: 0, byType: {}, lastCompactedAt: null };
  }
  if (!store.lake_bronze_archive_summary.byType || typeof store.lake_bronze_archive_summary.byType !== 'object') {
    store.lake_bronze_archive_summary.byType = {};
  }
  for (const ev of evicted) {
    const t = ev?.eventType || ev?.type || 'unknown';
    store.lake_bronze_archive_summary.byType[t] = (store.lake_bronze_archive_summary.byType[t] || 0) + 1;
  }
  store.lake_bronze_archive_summary.totalArchivedEvents =
    (Number(store.lake_bronze_archive_summary.totalArchivedEvents) || 0) + overflowCount;
  store.lake_bronze_archive_summary.lastCompactedAt = new Date().toISOString();
  return overflowCount;
}

export function saveDbStore(store) {
  compactBronzeLedger(store, 1000);
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(store, null, 2), 'utf8');
  } catch (e) {
    console.error('⚠️ Error writing to persistent DB file:', e.message);
  }
  hasSyncedWithCloud = true;
  if (isCloudStorageConfigured()) {
    saveDatabaseToBlob(store).catch(err => {
      console.warn('[CloudStorage] Background save warning:', err.message);
    });
  }
}

export async function persistToBlobIfConfigured(store) {
  if (isCloudStorageConfigured()) {
    try {
      await saveDatabaseToBlob(store);
    } catch (saveErr) {
      console.warn('[CloudStorage] Notice awaiting blob save:', saveErr.message);
    }
  }
}
