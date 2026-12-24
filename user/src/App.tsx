import { lazy } from 'react';
import { createBrowserRouter, Navigate, useLocation } from 'react-router';
import { LotusLoader } from '@/components/ornament';
import { Layout } from '@/layout/Layout';
import { useSession } from '@/stores/session';
import { RouteError } from '@/layout/RouteError';

const Home = lazy(() => import('@/pages/home/Home'));
const Shop = lazy(() => import('@/pages/shop/Shop'));
const Product = lazy(() => import('@/pages/product/Product'));
const Cart = lazy(() => import('@/pages/cart/CartPage'));
const Wishlist = lazy(() => import('@/pages/cart/WishlistPage'));
const Login = lazy(() => import('@/pages/auth/Login'));
const Register = lazy(() => import('@/pages/auth/Register'));
const Forgot = lazy(() => import('@/pages/auth/Forgot'));
const Checkout = lazy(() => import('@/pages/checkout/Checkout'));
const OrderPlaced = lazy(() => import('@/pages/checkout/OrderPlaced'));
const Track = lazy(() => import('@/pages/orders/Track'));
const Account = lazy(() => import('@/pages/account/Account'));
const Profile = lazy(() => import('@/pages/account/Profile'));
const Addresses = lazy(() => import('@/pages/account/Addresses'));
const Notifications = lazy(() => import('@/pages/account/Notifications'));
const Orders = lazy(() => import('@/pages/orders/Orders'));
const Order = lazy(() => import('@/pages/orders/Order'));
const InfoPage = lazy(() => import('@/pages/info/InfoPage'));
const Contact = lazy(() => import('@/pages/info/Contact'));
const NotFound = lazy(() => import('@/pages/info/NotFound'));

/** Pages that need a login send visitors to log in and then bring them back. */
function Private({ children }: { children: React.ReactNode }) {
  const { user, ready } = useSession();
  const here = useLocation();
  if (!ready) return <LotusLoader />;
  return user ? children : <Navigate replace to={`/login?next=${encodeURIComponent(here.pathname + here.search)}`} />;
}
const mine = (el: React.ReactNode) => <Private>{el}</Private>;
export const router = createBrowserRouter([{
  element: <Layout />, errorElement: <RouteError />,
  children: [
    { path: '/', element: <Home /> }, { path: '/shop', element: <Shop /> }, { path: '/product/:slug', element: <Product /> }, { path: '/cart', element: <Cart /> }, { path: '/wishlist', element: mine(<Wishlist />) },
    { path: '/login', element: <Login /> }, { path: '/register', element: <Register /> }, { path: '/forgot-password', element: <Forgot /> },
    { path: '/checkout', element: mine(<Checkout />) }, { path: '/order-placed/:id', element: mine(<OrderPlaced />) }, { path: '/track', element: <Track /> },
    { path: '/account', element: mine(<Account />) }, { path: '/account/profile', element: mine(<Profile />) }, { path: '/account/addresses', element: mine(<Addresses />) }, { path: '/account/notifications', element: mine(<Notifications />) },
    { path: '/account/orders', element: mine(<Orders />) }, { path: '/account/orders/:id', element: mine(<Order />) },
    { path: '/contact', element: <Contact /> },
    // about, faq, saree-care, shipping, returns, privacy, terms and photo-credits all come from the admin panel. Unknown addresses show the 404 page.
    { path: '/:slug', element: <InfoPage /> }, { path: '*', element: <NotFound /> },
  ],
}]);
