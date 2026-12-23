

import { useState, useId } from "react";
import { MapPin, Search, Check, X } from "lucide-react";

import {
  LOCATION_CITY,
  DISTRICTS,
  getWards,
  getStreets,
  normalizeLocation,
  formatLocation,
} from "@/lib/location-data";

import { getLegacyWards, getCurrentWardOptions } from "@/lib/legacy-ward-data";

import "./location-picker.css";

export type LocationValue = {
  city: string;
  district: string;
  ward: string;
  street: string;
};

type Props = {
  value: LocationValue;
  onChange: (value: LocationValue) => void;
  required?: boolean;
  disabled?: boolean;
  title?: string;
  note?: string;
};

export const INITIAL_LOCATION: LocationValue = {
  city: LOCATION_CITY,
  district: "",
  ward: "",
  street: "",
};

export function LocationPicker({
  value,
  onChange,
  required = false,
  disabled = false,
  title = "Vị trí phòng",
  note = "Thông tin khu vực công khai",
}: Props) {
  const uid = useId();

  const [streetOpen, setStreetOpen] = useState(false);
  const [legacySelection, setLegacySelection] = useState<{
    district: string;
    oldWard: string;
    currentWard: string;
  } | null>(null);

  // Optional UI-only helper: never persisted in the room payload.
  const legacyWard =
    legacySelection?.district === value.district &&
    legacySelection.currentWard === value.ward
      ? legacySelection.oldWard
      : "";
  const legacyWards = getLegacyWards(value.district);
  const currentWardOptions = getCurrentWardOptions(value.district, legacyWard);

  function selectLegacyWard(oldWard: string) {
    if (!oldWard) {
      setLegacySelection(null);
      return;
    }
    const candidates = getCurrentWardOptions(value.district, oldWard);
    // Never guess the destination of a split ward.
    const ward = candidates.length === 1 ? candidates[0] : "";
    setLegacySelection({ district: value.district, oldWard, currentWard: ward });
    setStreetOpen(false);
    onChange({ ...value, ward });
  }

  const wards = getWards(value.district);
  const streets = getStreets(
    value.district,
    value.street
  );

  

  const publicAddress = formatLocation(value);

  function update(
    field: keyof LocationValue,
    next: string
  ) {
    if (field === "district") {
      setLegacySelection(null);
      onChange({
        ...value,
        district: next,
        ward: "",
        street: "",
      });

      setStreetOpen(false);
      return;
    }

    if (field === "ward") {
      setLegacySelection(null);
      onChange({
        ...value,
        ward: next,
        street: "",
      });

      setStreetOpen(false);
      return;
    }

    onChange({
      ...value,
      [field]: next,
    });
  }

  return (
    <fieldset
      className="lp-root"
      disabled={disabled}
    >
      <div className="lp-heading">
        <div className="lp-icon">
          <MapPin size={21} />
        </div>

        <div>
          <h3>{title}</h3>
          <p>{note}</p>
        </div>
      </div>

      <div className="lp-grid">

        <label className="lp-field">
          <span>
            Tỉnh / Thành phố
            {required && <b> *</b>}
          </span>

          <select
            value={value.city}
            required={required}
            onChange={e =>
              update("city", e.target.value)
            }
          >
            <option value={LOCATION_CITY}>
              {LOCATION_CITY}
            </option>
          </select>
        </label>

        <label className="lp-field">
          <span>
            Khu vực
            {required && <b> *</b>}
          </span>

          <select
            value={value.district}
            required={required}
            onChange={e =>
              update("district", e.target.value)
            }
          >
            <option value="">
              Chọn khu vực
            </option>

            {DISTRICTS.map(district => (
              <option
                key={district}
                value={district}
              >
                {district}
              </option>
            ))}
          </select>
        </label>

        <label className="lp-field">
          <span>Phường cũ (không bắt buộc)</span>
          <select
            value={legacyWard}
            disabled={disabled || !value.district || !legacyWards.length}
            onChange={e => selectLegacyWard(e.target.value)}
          >
            <option value="">Chọn phường cũ (nếu biết)</option>
            {legacyWards.map(ward => (
              <option key={ward} value={ward}>{ward}</option>
            ))}
          </select>
          <small className="lp-note" aria-live="polite">
            {currentWardOptions.length > 1
              ? `Chọn phường mới phù hợp: ${currentWardOptions.join(" / ")}.`
              : currentWardOptions.length === 1
                ? `Đã tự động chuyển sang ${currentWardOptions[0]}.`
                : "Có thể bỏ qua và chọn phường/xã hiện tại như trước."}
          </small>
        </label>

        <label className="lp-field">
  <span>
    Phường / Xã
    {required && <b> *</b>}
  </span>

  <select
    value={value.ward}
    required={required}
    disabled={disabled || !value.district}
    onChange={e => update("ward", e.target.value)}
  >
    <option value="">
      {value.district
        ? "Chọn phường / xã"
        : "Vui lòng chọn khu vực trước"}
    </option>

    {[...wards]
      .sort((a, b) => a.localeCompare(b, "vi"))
      .map(ward => (
        <option key={ward} value={ward}>
          {ward}
        </option>
      ))}
  </select>

  {value.district && (
    <small className="lp-note">
      {wards.length} phường / xã trong danh mục
    </small>
  )}
</label>

        <div className="lp-field lp-street">

          <label htmlFor={`${uid}-street`}>
            Tên đường
            {required && <b> *</b>}
          </label>

          <div className="lp-search">

            <Search size={17} />

            <input
              id={`${uid}-street`}
              value={value.street}
              required={required}
              disabled={
                disabled ||
                !value.district ||
                !value.ward.trim()
              }
              autoComplete="off"
              placeholder="Tìm hoặc nhập tên đường"
              onFocus={() => setStreetOpen(true)}
              onBlur={() => setStreetOpen(false)}
              onChange={e => {
                update("street", e.target.value);
                setStreetOpen(true);
              }}
              onKeyDown={e => {
                if (e.key === "Escape") {
                  setStreetOpen(false);
                }
              }}
            />

            {value.street && (
              <button
                type="button"
                aria-label="Xóa tên đường"
                onClick={() => {
                  update("street", "");
                  setStreetOpen(false);
                }}
              >
                <X size={16} />
              </button>
            )}

          </div>

          {streetOpen &&
            value.district &&
            value.ward.trim() && (
              <div className="lp-suggestions">

                {streets.slice(0, 12).map(street => (
                  <button
                    key={street}
                    type="button"
                    onPointerDown={e =>
                      e.preventDefault()
                    }
                    onClick={() => {
                      update("street", street);
                      setStreetOpen(false);
                    }}
                  >
                    <MapPin size={15} />

                    <span>{street}</span>

                    {normalizeLocation(street) ===
                      normalizeLocation(value.street) && (
                        <Check size={16} />
                    )}
                  </button>
                ))}

                {!streets.length && (
                  <div className="lp-no-result">
                    Chưa có tên đường phù hợp.
                    Bạn có thể nhập thủ công.
                  </div>
                )}

              </div>
            )}

        </div>

      </div>

      <div className="lp-preview">

        <div className="lp-preview-title">
          <MapPin size={16} />
          Địa chỉ hiển thị công khai
        </div>

        <strong>
          {value.street
            ? publicAddress
            : "Chưa hoàn thiện địa chỉ"}
        </strong>

        <small>
          Không nhập số nhà hoặc số hẻm
          vào trường tên đường.
          Địa chỉ chính xác được lưu riêng.
        </small>

      </div>

    </fieldset>
  );
}

