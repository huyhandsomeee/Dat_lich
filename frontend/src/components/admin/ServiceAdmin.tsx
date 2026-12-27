import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Check, Pencil, Plus } from 'lucide-react';
import { ApiError, type Service, api, money } from '../../types';

type Props = {
  services: Service[];
  onChange: () => Promise<void>;
  onUnauthorized: () => void;
};

type ServiceForm = { name: string; description: string; durationMin: string; price: string };
const emptyForm = (): ServiceForm => ({ name: '', description: '', durationMin: '45', price: '150000' });

export function ServiceAdmin({ services, onChange, onUnauthorized }: Props) {
  const [form, setForm] = useState<ServiceForm>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const controllerRef = useRef<AbortController | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  const resetForm = () => {
    setEditingId(null);
    setForm(emptyForm());
    setError('');
  };

  const saveService = async (event: FormEvent) => {
    event.preventDefault();
    if (controllerRef.current) return;
    setError('');
    setNotice('');
    const body = {
      name: form.name.trim(),
      description: form.description.trim(),
      durationMin: Number(form.durationMin),
      price: Number(form.price),
    };
    if (body.name.length < 2 || body.name.length > 100 || body.description.length > 1000 ||
      !form.durationMin.trim() || !Number.isInteger(body.durationMin) || body.durationMin < 15 || body.durationMin > 660 ||
      !form.price.trim() || !Number.isInteger(body.price) || body.price < 0 || body.price > 100000000) {
      setError('Kiểm tra tên (2–100 ký tự), mô tả (tối đa 1000), thời lượng (15–660 phút) và giá (0–100.000.000đ).');
      return;
    }
    const controller = new AbortController();
    controllerRef.current = controller;
    setSaving(true);
    try {
      await api(editingId ? `/admin/services/${editingId}` : '/admin/services', {
        method: editingId ? 'PATCH' : 'POST',
        body: JSON.stringify(body),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setNotice(editingId ? 'Đã lưu thay đổi dịch vụ.' : 'Đã thêm dịch vụ.');
      resetForm();
      await onChange();
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof ApiError && err.status === 401) onUnauthorized();
      else setError(err instanceof Error ? err.message : 'Không thể lưu dịch vụ.');
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        if (!controller.signal.aborted) setSaving(false);
      }
    }
  };

  const toggleService = async (service: Service) => {
    if (controllerRef.current) return;
    const active = service.active !== false;
    const controller = new AbortController();
    controllerRef.current = controller;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await api(`/admin/services/${service.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !active }),
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setNotice(active ? 'Đã ẩn dịch vụ khỏi trang đặt lịch.' : 'Đã mở dịch vụ trên trang đặt lịch.');
      await onChange();
    } catch (err) {
      if (controller.signal.aborted) return;
      if (err instanceof ApiError && err.status === 401) onUnauthorized();
      else setError(err instanceof Error ? err.message : 'Không thể cập nhật dịch vụ.');
    } finally {
      if (controllerRef.current === controller) {
        controllerRef.current = null;
        if (!controller.signal.aborted) setSaving(false);
      }
    }
  };

  return (
    <div className="admin-services">
      {error && <div className="form-error-box" role="alert">{error}</div>}
      {notice && <p className="admin-service-notice" role="status">{notice}</p>}
      <div className="services-admin-grid">
        <section className="admin-table-section" aria-labelledby="service-list-title">
          <div className="admin-toolbar">
            <div>
              <h1 id="service-list-title" className="admin-toolbar-title">Bảng dịch vụ tại tiệm</h1>
              <p className="admin-service-help">Thêm, sửa hoặc ẩn dịch vụ trên trang đặt lịch. Lịch hẹn đã lưu không bị xóa.</p>
            </div>
          </div>
          <div>
            {services.map((service) => {
              const active = service.active !== false;
              return (
                <div key={service.id} className="service-admin-row">
                  <div className="admin-service-copy">
                    <strong>{service.name}</strong>
                    <span className="font-mono">{service.durationMin} phút • {money(service.price)}</span>
                    {service.description && <p>{service.description}</p>}
                  </div>
                  <div className="admin-service-actions">
                    <button
                      type="button"
                      className="btn-secondary"
                      aria-label={`Sửa dịch vụ ${service.name}`}
                      disabled={saving}
                      onClick={() => {
                        setEditingId(service.id);
                        setForm({ name: service.name, description: service.description || '', durationMin: String(service.durationMin), price: String(service.price) });
                        setError('');
                        setNotice('');
                        nameRef.current?.focus();
                      }}
                    >
                      <Pencil size={14} aria-hidden="true" />
                      Sửa
                    </button>
                    <button
                      type="button"
                      className={`badge-status ${active ? 'paid' : 'unpaid'}`}
                      aria-label={`${active ? 'Ẩn' : 'Mở'} dịch vụ ${service.name}`}
                      disabled={saving}
                      onClick={() => void toggleService(service)}
                    >
                      {active ? 'Đang mở' : 'Đã ẩn'}
                    </button>
                  </div>
                </div>
              );
            })}
            {!services.length && <p className="admin-service-empty">Chưa có dịch vụ. Thêm dịch vụ để khách có thể đặt lịch.</p>}
          </div>
        </section>

        <form className="surface-card" onSubmit={saveService} aria-labelledby="service-form-title">
          <h2 id="service-form-title" className="admin-toolbar-title">{editingId ? 'Sửa dịch vụ' : 'Thêm dịch vụ mới'}</h2>
          <fieldset className="admin-service-fields" disabled={saving}>
            <div className="field-group">
              <label htmlFor="svc-name" className="field-label">Tên dịch vụ</label>
              <input ref={nameRef} id="svc-name" className="field-input" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Ví dụ: Cắt + Uốn xoăn nhẹ" required minLength={2} maxLength={100} />
            </div>
            <div className="field-group">
              <label htmlFor="svc-desc" className="field-label">Mô tả ngắn</label>
              <textarea id="svc-desc" className="field-input" value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Tư vấn, cắt và tạo kiểu hoàn thiện" maxLength={1000} rows={3} />
            </div>
            <div className="form-grid-2">
              <div className="field-group">
                <label htmlFor="svc-dur" className="field-label">Thời lượng (phút)</label>
                <input id="svc-dur" type="number" className="field-input font-mono" value={form.durationMin} onChange={(event) => setForm({ ...form, durationMin: event.target.value })} min={15} max={660} step={1} required />
              </div>
              <div className="field-group">
                <label htmlFor="svc-price" className="field-label">Giá (VNĐ)</label>
                <input id="svc-price" type="number" className="field-input font-mono" value={form.price} onChange={(event) => setForm({ ...form, price: event.target.value })} min={0} max={100000000} step={1} required />
              </div>
            </div>
            <button type="submit" className="btn-primary">
              {editingId ? <Check size={17} aria-hidden="true" /> : <Plus size={17} aria-hidden="true" />}
              {saving ? 'Đang lưu...' : editingId ? 'Lưu thay đổi' : 'Thêm dịch vụ'}
            </button>
            {editingId && <button type="button" className="btn-secondary" onClick={resetForm}>Hủy chỉnh sửa</button>}
          </fieldset>
        </form>
      </div>
    </div>
  );
}
