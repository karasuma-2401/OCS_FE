import { useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/shared/Button';
import { customerReturnUrl } from './customerNavigation';

export function CustomerReturnButton() {
  const location = useLocation();
  const navigate = useNavigate();
  const target = customerReturnUrl(location.search);
  return target ? <div className="mb-4 print:hidden"><Button variant="outline" size="sm" startIcon={<ArrowLeft size={15} aria-hidden="true" />} onClick={() => navigate(target)}>Quay lại hồ sơ khách hàng</Button></div> : null;
}
