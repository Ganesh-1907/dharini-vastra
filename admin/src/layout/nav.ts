import type { IconName } from '@/ui/icon';

interface NavItem { to: string; label: string; icon: IconName; owner?: boolean }
export const NAV: { title: string; items: NavItem[] }[] = [
  { title: 'Selling', items: [
    { to: '/', label: 'Dashboard', icon: 'home' },
    { to: '/orders', label: 'Orders', icon: 'orders' },
    { to: '/payments', label: 'Payments', icon: 'payments' },
    { to: '/returns', label: 'Returns', icon: 'returns' },
    { to: '/customers', label: 'Customers', icon: 'customers' },
    { to: '/reviews', label: 'Reviews', icon: 'reviews' },
  ] },
  { title: 'Catalogue', items: [
    { to: '/products', label: 'Products', icon: 'products' },
    { to: '/inventory', label: 'Inventory', icon: 'inventory' },
    { to: '/groups', label: 'Categories and fabrics', icon: 'groups' },
    { to: '/home', label: 'Home page products', icon: 'shelf' },
    { to: '/coupons', label: 'Coupons', icon: 'coupons', owner: true },
  ] },
  { title: 'Store', items: [
    { to: '/content', label: 'Store content', icon: 'content', owner: true },
    { to: '/settings', label: 'Settings', icon: 'settings', owner: true },
    { to: '/team', label: 'Team', icon: 'team', owner: true },
    { to: '/audit', label: 'Audit log', icon: 'audit', owner: true },
  ] },
];
