import { useState, useEffect } from 'react';
import { Monitor, X, Check, Network, ShieldAlert, Cpu } from 'lucide-react';
import machineService from '../../../shared/api/machine.service';
import hardwareService from '../../../shared/api/hardwareService';
import {
  ComputerStatus,
  COMPUTER_STATUS_OPTIONS,
} from '../../../shared/constants/stationConstants';
import MachineZoneSelect from './MachineZoneSelect';

// Strict Format Validation Regexes
const IPV4_REGEX =
  /^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$/;
const MAC_REGEX = /^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$/;

/**
 * EditMachineModal Component
 * Allows editing machine specifications (Name, Zone, IP, MAC, Status, Remote status)
 * Reuses centralized ComputerStatus enums & COMPUTER_STATUS_OPTIONS.
 */
export default function EditMachineModal({ isOpen = false, machine = null, onClose, onSubmit }) {
  const [zones, setZones] = useState([]);
  const [loadingZones, setLoadingZones] = useState(false);
  const [hardwareProfiles, setHardwareProfiles] = useState([]);
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [errorNotice, setErrorNotice] = useState(null);

  const [formData, setFormData] = useState({
    computer_name: '',
    zone_id: '1',
    hardware_profile_id: '1',
    ip_address: '',
    mac_address: '',
    status: ComputerStatus.ONLINE,
    is_remote_enabled: false,
  });

  // Extract primitive identifiers for optimized useEffect dependency array
  const machineId = machine?.computer_id || machine?.id;
  const machineIp = machine?.ip || machine?.ip_address;
  const machineMac = machine?.mac_address;
  const machineStatus = machine?.status;
  const machineZoneId = machine?.zoneId || machine?.zone_id;
  const machineProfileId = machine?.hardware_profile_id;
  const machineRemote = machine?.is_remote_enabled;

  // Optimized useEffect: Depend on primitive identifiers instead of whole object reference
  useEffect(() => {
    if (isOpen && machine) {
      const rawZoneId = machineZoneId ? String(machineZoneId).replace('zone-', '') : '1';
      const rawProfileId = machineProfileId ? String(machineProfileId) : rawZoneId;

      // Auto-sanitize legacy malformed MAC if present (e.g. 3-char octet like :16B)
      let cleanMac = (machineMac || '').trim();
      if (cleanMac && !MAC_REGEX.test(cleanMac)) {
        const parts = cleanMac.split(/[:-]/);
        if (parts.length === 6) {
          const sanitizedParts = parts.map((p) => p.slice(0, 2).padStart(2, '0').toUpperCase());
          const candidateMac = sanitizedParts.join(':');
          if (MAC_REGEX.test(candidateMac)) {
            cleanMac = candidateMac;
          }
        }
      }

      setFormData({
        computer_name: machine.id || machine.computer_name || '',
        zone_id: rawZoneId,
        hardware_profile_id: rawProfileId,
        ip_address: machineIp || '',
        mac_address: cleanMac,
        status: String(machineStatus || ComputerStatus.ONLINE).toUpperCase(),
        is_remote_enabled: Boolean(machineRemote),
      });
      setErrors({});
      setErrorNotice(null);
    }
  }, [
    isOpen,
    machineId,
    machineIp,
    machineMac,
    machineStatus,
    machineZoneId,
    machineProfileId,
    machineRemote,
  ]);

  // Load active computer zones and hardware profiles from backend API
  useEffect(() => {
    if (isOpen) {
      const fetchModalData = async () => {
        setLoadingZones(true);
        setLoadingProfiles(true);
        try {
          const [zonesData, specsData] = await Promise.all([
            machineService.getZones(),
            hardwareService.getHardwareSpecs(),
          ]);
          if (Array.isArray(zonesData) && zonesData.length > 0) {
            setZones(zonesData);
          }
          if (specsData && Array.isArray(specsData.specs)) {
            setHardwareProfiles(specsData.specs);
          }
        } catch (err) {
          console.warn('Lỗi khi nạp danh sách dữ liệu modal:', err.message);
        } finally {
          setLoadingZones(false);
          setLoadingProfiles(false);
        }
      };
      fetchModalData();
    }
  }, [isOpen]);

  if (!isOpen || !machine) return null;

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => {
      const next = {
        ...prev,
        [name]: type === 'checkbox' ? checked : value,
      };
      // Khi người dùng thay đổi Zone, tự động đề xuất hardware_profile_id chuẩn của Zone đó
      if (name === 'zone_id') {
        const matchingProfile = hardwareProfiles.find(
          (hp) => String(hp.zoneId || hp.zone_id) === String(value)
        );
        if (matchingProfile) {
          next.hardware_profile_id = String(matchingProfile.profile_id);
        }
      }
      return next;
    });

    // Clear specific field validation error upon typing
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: null }));
    }
  };

  const validateForm = () => {
    const newErrors = {};

    if (!formData.computer_name.trim()) {
      newErrors.computer_name = 'Tên máy trạm không được để trống.';
    }

    if (!formData.ip_address.trim()) {
      newErrors.ip_address = 'Địa chỉ IP không được để trống.';
    } else if (!IPV4_REGEX.test(formData.ip_address.trim())) {
      newErrors.ip_address = 'IP không đúng định dạng IPv4 (VD: 192.168.1.101).';
    }

    if (!formData.mac_address.trim()) {
      newErrors.mac_address = 'Địa chỉ MAC không được để trống.';
    } else if (!MAC_REGEX.test(formData.mac_address.trim())) {
      newErrors.mac_address = 'MAC không đúng định dạng (VD: F4:D4:88:5A:01:01).';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorNotice(null);

    if (!validateForm()) return;

    setSubmitting(true);
    try {
      const computerId = machine.computer_id || machine.id;
      const targetZoneId = Number(formData.zone_id) || 1;
      const targetProfileId = Number(formData.hardware_profile_id) || targetZoneId;

      const payload = {
        computer_name: formData.computer_name.trim(),
        zone_id: targetZoneId,
        hardware_profile_id: targetProfileId,
        ip_address: formData.ip_address.trim(),
        mac_address: formData.mac_address.trim(),
        status: formData.status,
        is_remote_enabled: formData.is_remote_enabled,
      };

      if (onSubmit) {
        await onSubmit(computerId, payload);
      }
      if (onClose) onClose();
    } catch (err) {
      setErrorNotice(err.message || 'Lỗi khi cập nhật máy trạm. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-150 border border-slate-200">
        {/* Header */}
        <div className="p-4 bg-slate-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-indigo-400 flex items-center justify-center shadow-xs">
              <Monitor className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-extrabold tracking-tight text-white leading-tight">
                Chỉnh Sửa Thông Tin Máy Trạm ({machine.id})
              </h3>
              <p className="text-xs text-slate-400">
                Cập nhật phân khu, thông số IP/MAC &amp; trạng thái máy
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit}>
          <div className="p-5 flex flex-col gap-4 text-xs font-semibold text-slate-700">
            {/* Inline Error Notice Banner (Non-blocking UI error display) */}
            {errorNotice && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-semibold flex items-center gap-2 animate-in fade-in duration-150">
                <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorNotice}</span>
              </div>
            )}

            {/* Row 1: Machine Name & Status */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Machine Name */}
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="edit-machine-name"
                  className="text-[11px] uppercase tabular-nums font-bold text-slate-600"
                >
                  Tên Máy Trạm *
                </label>
                <input
                  id="edit-machine-name"
                  type="text"
                  name="computer_name"
                  value={formData.computer_name}
                  onChange={handleChange}
                  required
                  placeholder="VD: PC-001"
                  className={`px-3 py-2 bg-white border rounded-xl font-mono text-xs text-slate-900 font-extrabold focus:outline-none focus:ring-2 ${
                    errors.computer_name
                      ? 'border-rose-500 ring-rose-500/30'
                      : 'border-slate-300 focus:ring-indigo-500/30'
                  }`}
                />
                {errors.computer_name && (
                  <span className="text-[10px] text-rose-600 font-semibold">
                    {errors.computer_name}
                  </span>
                )}
              </div>

              {/* Status */}
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="edit-machine-status"
                  className="text-[11px] uppercase tabular-nums font-bold text-slate-600"
                >
                  Trạng Thái Hoạt Động *
                </label>
                <select
                  id="edit-machine-status"
                  name="status"
                  value={formData.status}
                  onChange={handleChange}
                  className="px-3 py-2 bg-slate-50 border border-slate-300 rounded-xl text-xs text-slate-900 font-bold focus:bg-white focus:ring-2 focus:ring-indigo-500/30 focus:outline-none cursor-pointer"
                >
                  {COMPUTER_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Row 2: Dynamic Zone Selection */}
            <MachineZoneSelect
              zones={zones}
              selectedZoneId={formData.zone_id}
              loadingZones={loadingZones}
              onChange={handleChange}
              name="zone_id"
              accentColor="indigo"
            />

            {/* Row 2.5: Hardware Profile Selection (Chỉ có ở Edit Modal để xử lý linh kiện ngoại lệ / bảo hành) */}
            {(() => {
              const defaultZoneProfile = hardwareProfiles.find(
                (hp) => String(hp.zoneId || hp.zone_id) === String(formData.zone_id)
              );
              const selectedProfile =
                hardwareProfiles.find(
                  (hp) => String(hp.profile_id) === String(formData.hardware_profile_id)
                ) || defaultZoneProfile;

              const isOverrideHardware = Boolean(
                selectedProfile &&
                defaultZoneProfile &&
                String(selectedProfile.profile_id) !== String(defaultZoneProfile.profile_id)
              );

              return (
                <div
                  className={`flex flex-col gap-2 p-3.5 rounded-xl border transition-colors ${
                    isOverrideHardware
                      ? 'bg-amber-50/70 border-amber-300'
                      : 'bg-slate-50 border-slate-200/90'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] uppercase tabular-nums font-bold text-slate-700 flex items-center gap-1.5">
                      <Cpu
                        className={`w-3.5 h-3.5 ${isOverrideHardware ? 'text-amber-600' : 'text-indigo-600'}`}
                      />
                      Cấu Hình Phần Cứng (Hardware Profile)
                    </label>
                    {isOverrideHardware ? (
                      <span className="text-[10px] text-amber-900 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded font-extrabold flex items-center gap-1 animate-in fade-in">
                        ⚠️ Linh kiện thay thế / Bảo hành
                      </span>
                    ) : (
                      <span className="text-[10px] text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded font-bold flex items-center gap-1">
                        ✓ Chuẩn theo phân khu
                      </span>
                    )}
                  </div>

                  {loadingProfiles ? (
                    <div className="text-slate-400 tabular-nums text-xs flex items-center gap-2">
                      <span className="animate-spin">⏳</span> Đang tải danh sách cấu hình...
                    </div>
                  ) : (
                    <select
                      name="hardware_profile_id"
                      value={formData.hardware_profile_id}
                      onChange={handleChange}
                      className={`w-full px-3 py-2 bg-white border rounded-xl text-xs font-bold text-slate-900 focus:outline-hidden focus:ring-2 cursor-pointer ${
                        isOverrideHardware
                          ? 'border-amber-300 focus:ring-amber-500/30'
                          : 'border-slate-300 focus:ring-indigo-500/30'
                      }`}
                    >
                      {hardwareProfiles.map((hp) => {
                        const isDefault =
                          String(hp.zoneId || hp.zone_id) === String(formData.zone_id);
                        return (
                          <option key={hp.profile_id} value={String(hp.profile_id)}>
                            {hp.profileName}{' '}
                            {isDefault
                              ? '(Mặc định Zone này)'
                              : `(Khác: Zone ${hp.zoneId || hp.zone_id})`}{' '}
                            - {hp.gpu?.model || hp.gpu_model || ''}
                          </option>
                        );
                      })}
                    </select>
                  )}

                  {/* Thẻ tóm tắt thông số cấu hình đang chọn */}
                  {selectedProfile && (
                    <div className="p-2.5 bg-white border border-slate-200 rounded-lg text-[11px] text-slate-600 flex flex-col gap-1 shadow-2xs">
                      <div className="font-extrabold text-slate-800 flex items-center justify-between">
                        <span>{selectedProfile.description || selectedProfile.profileName}</span>
                        {isOverrideHardware && (
                          <span className="text-[10px] text-amber-700 font-normal">
                            (Đang chọn đè cấu hình khác)
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 flex-wrap tabular-nums text-[10px] text-slate-600">
                        <span>
                          CPU:{' '}
                          <strong className="text-slate-800">
                            {selectedProfile.cpu?.model || selectedProfile.cpu_model || 'Chuẩn'}
                          </strong>
                        </span>
                        <span>•</span>
                        <span>
                          GPU:{' '}
                          <strong className="text-indigo-700 font-bold">
                            {selectedProfile.gpu?.model || selectedProfile.gpu_model || 'Chuẩn'}
                          </strong>
                        </span>
                        <span>•</span>
                        <span>
                          RAM:{' '}
                          <strong className="text-slate-800">
                            {selectedProfile.ram?.capacity ||
                              selectedProfile.ram_capacity ||
                              'Chuẩn'}
                          </strong>
                        </span>
                      </div>
                      {isOverrideHardware && (
                        <p className="text-[10px] text-amber-700 font-medium border-t border-amber-100 pt-1 mt-0.5">
                          * Lưu ý: Máy trạm đang áp dụng mẫu cấu hình này khác với cấu hình mặc định
                          của Phân khu hiện tại.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Row 3: IP & MAC Configuration */}
            <div className="p-3.5 bg-slate-50 border border-slate-200/90 rounded-xl flex flex-col gap-3">
              <div className="flex items-center justify-between border-b pb-2">
                <span className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
                  <Network className="w-4 h-4 text-indigo-600" />
                  Thông Số Mạng LAN &amp; MAC
                </span>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-700 font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    name="is_remote_enabled"
                    checked={formData.is_remote_enabled}
                    onChange={handleChange}
                    className="rounded text-indigo-600 accent-indigo-600 cursor-pointer"
                  />
                  <span>Bật Cloud Remote</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* IP Field */}
                <div className="flex flex-col gap-1">
                  <label htmlFor="edit-machine-ip" className="text-[11px] font-bold text-slate-600">
                    Địa Chỉ IP *
                  </label>
                  <input
                    id="edit-machine-ip"
                    type="text"
                    name="ip_address"
                    value={formData.ip_address}
                    onChange={handleChange}
                    required
                    pattern="^(?:(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(?:25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)$"
                    placeholder="192.168.1.101"
                    className={`px-3 py-1.5 bg-white border rounded-lg font-mono text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 ${
                      errors.ip_address
                        ? 'border-rose-500 ring-rose-500/30 text-rose-900'
                        : 'border-slate-300 focus:ring-indigo-500/30'
                    }`}
                  />
                  {errors.ip_address && (
                    <span className="text-[10px] text-rose-600 font-semibold mt-0.5">
                      {errors.ip_address}
                    </span>
                  )}
                </div>

                {/* MAC Field */}
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor="edit-machine-mac"
                    className="text-[11px] font-bold text-slate-600"
                  >
                    Địa Chỉ MAC *
                  </label>
                  <input
                    id="edit-machine-mac"
                    type="text"
                    name="mac_address"
                    value={formData.mac_address}
                    onChange={handleChange}
                    required
                    pattern="^([0-9A-Fa-f]{2}[:-]){5}([0-9A-Fa-f]{2})$"
                    placeholder="F4:D4:88:5A:01:01"
                    className={`px-3 py-1.5 bg-white border rounded-lg font-mono text-xs font-bold text-slate-900 focus:outline-none focus:ring-2 ${
                      errors.mac_address
                        ? 'border-rose-500 ring-rose-500/30 text-rose-900'
                        : 'border-slate-300 focus:ring-indigo-500/30'
                    }`}
                  />
                  {errors.mac_address && (
                    <span className="text-[10px] text-rose-600 font-semibold mt-0.5">
                      {errors.mac_address}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Footer Action Buttons */}
          <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 bg-slate-200 hover:bg-slate-300/80 text-slate-800 font-bold rounded-xl text-xs transition-colors cursor-pointer"
            >
              Hủy Bỏ
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-extrabold rounded-xl text-xs shadow-md transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              <span>{submitting ? 'Đang Lưu...' : 'Lưu Thay Đổi'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
