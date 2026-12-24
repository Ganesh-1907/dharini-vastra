import { lazy, type ComponentType } from 'react';
import { createBrowserRouter, Navigate } from 'react-router';
import { OwnerOnly } from './layout/OwnerOnly';
import { RouteError } from './layout/RouteError';
import { Shell } from './layout/Shell';

const page = (load: () => Promise<{ default: ComponentType }>) => {
  const Page = lazy(load);
  return <Page />;
};

export const router = createBrowserRouter([
  {
    element: <Shell />,
    errorElement: <RouteError />,
    children: [
      { index: true, element: page(() => import('./pages/DashboardPage')) },
      // Someone who opened /login lands on the dashboard once they are in.
      { path: 'login', element: <Navigate to="/" replace /> },
      { path: 'orders', element: page(() => import('./pages/orders/OrdersPage')) },
      { path: 'orders/:id', element: page(() => import('./pages/orders/OrderPage')) },
      { path: 'payments', element: page(() => import('./pages/orders/PaymentsPage')) },
      { path: 'returns', element: page(() => import('./pages/orders/ReturnsPage')) },
      { path: 'customers', element: page(() => import('./pages/CustomersPage')) },
      { path: 'customers/:id', element: page(() => import('./pages/CustomerPage')) },
      { path: 'reviews', element: page(() => import('./pages/ReviewsPage')) },
      { path: 'products', element: page(() => import('./pages/products/ProductsPage')) },
      { path: 'products/new', element: page(() => import('./pages/products/NewProductPage')) },
      { path: 'products/:id', element: page(() => import('./pages/products/EditProductPage')) },
      { path: 'inventory', element: page(() => import('./pages/products/InventoryPage')) },
      { path: 'groups', element: <Navigate to="/groups/categories" replace /> },
      { path: 'groups/:kind', element: page(() => import('./pages/content/GroupsPage')) },
      { path: 'home', element: <Navigate to="/home/new-arrivals" replace /> },
      { path: 'home/:shelf', element: page(() => import('./pages/content/HomePage')) },
      { path: 'account', element: page(() => import('./pages/AccountPage')) },
      {
        element: <OwnerOnly />,
        children: [
          { path: 'coupons', element: page(() => import('./pages/CouponsPage')) },
          { path: 'content', element: <Navigate to="/content/hero" replace /> },
          { path: 'content/pages', element: page(() => import('./pages/content/InfoPagesPage')) },
          { path: 'content/pages/:id', element: page(() => import('./pages/content/InfoPageEditor')) },
          { path: 'content/newsletter', element: page(() => import('./pages/content/NewsletterPage')) },
          { path: 'content/:type', element: page(() => import('./pages/content/BlocksPage')) },
          { path: 'settings', element: <Navigate to="/settings/store" replace /> },
          { path: 'settings/:section', element: page(() => import('./pages/settings/SettingsPage')) },
          { path: 'team', element: page(() => import('./pages/TeamPage')) },
          { path: 'audit', element: page(() => import('./pages/AuditPage')) },
        ],
      },
      { path: '*', element: page(() => import('./pages/NotFoundPage')) },
    ],
  },
]);
