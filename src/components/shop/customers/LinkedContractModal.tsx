import { getContractDetail } from '@/api/contracts';
import { Button, ErrorState, Modal, SkeletonLoading } from '@/components/shared';
import { UnifiedContractSheet } from '../UnifiedContractSheet';
import { useLinkedRecord } from './useLinkedRecord';

export function LinkedContractModal({ id, onClose }: { id: string; onClose: () => void }) {
  const { record, error, retry } = useLinkedRecord(id, getContractDetail);
  return <Modal open title={record ? `Hợp đồng ${record.contractNumber}` : 'Chi tiết hợp đồng'} onClose={onClose} className="!max-w-5xl" footer={<Button variant="outline" onClick={onClose}>Đóng</Button>}>
    {error ? <ErrorState title="Không thể mở hợp đồng" description={error} onRetry={retry} /> : !record ? <SkeletonLoading variant="detail" label="Đang tải hợp đồng…" /> : <UnifiedContractSheet {...record} signatureDataUrl={record.customerSignatureDataUrl} />}
  </Modal>;
}
