import { useQuery } from '@tanstack/react-query';
import { useParams } from 'react-router';
import { api, call } from '@/api/client';
import { QueryView } from '@/ui/states';
import { ProductEditor } from './ProductEditor';

export default function EditProductPage() {
  const { id = '' } = useParams();
  const query = useQuery({ queryKey: ['product', id], queryFn: () => call(api.GET('/admin/products/{id}', { params: { path: { id } } })) });
  return <QueryView query={query}>{(product) => <ProductEditor key={product.id} product={product} />}</QueryView>;
}
