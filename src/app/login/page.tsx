
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Eye,
  EyeOff,
  Mail,
  LockKeyhole,
  ArrowRight,
} from "lucide-react";

import { apiFetch, ApiError } from "@/lib/api-client";
import { LivoLogo } from "@/components/LivoLogo";

export default function LoginPage() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      await apiFetch("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email: email.trim(), password }),
      });

      router.replace("/");
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setError("Email hoặc mật khẩu không chính xác.");
      } else {
        setError(err instanceof Error ? err.message : "Đã xảy ra lỗi. Vui lòng thử lại.");
      }
    } finally {
      setLoading(false);
    }
  }


  return (
    <main className="livo-login-page">

      {/* LEFT BRAND PANEL */}
      <section className="livo-login-visual">
        <div className="livo-visual-top">
          <div className="livo-visual-badge">
            PROPERTY MANAGEMENT PLATFORM
          </div>
        </div>

        <div className="livo-visual-hero">
          <div className="livo-orange-line" />

          <h1>
            Quản lý bất động sản.
            <br />
            <span>Đơn giản hơn.</span>
          </h1>

          <p>
            Quản lý phòng cho thuê, khách hàng,
            hợp đồng và hoạt động kinh doanh
            trên một nền tảng duy nhất.
          </p>

          <div className="livo-visual-features">
            <div>Quản lý kho phòng</div>
            <div>Quản lý khách hàng</div>
            <div>Theo dõi hoạt động</div>
          </div>
        </div>

        <div className="livo-visual-footer">
          HATI LIVING © 2026
        </div>
      </section>

      {/* RIGHT LOGIN PANEL */}
      <section className="livo-login-form-side">
        <div className="livo-login-box">

          {/* LOGO */}
          <div className="livo-logo-wrap">
            <LivoLogo className="livo-login-logo" />
          </div>

          <div className="livo-login-heading">
            <div className="livo-login-kicker">
              WELCOME BACK
            </div>

            <h2>Chào mừng trở lại!</h2>

            <p>
              Đăng nhập vào hệ thống quản lý HATI LIVING.
            </p>
          </div>

          {/* LOGIN FORM */}
          <form onSubmit={handleLogin}>

            {/* EMAIL */}
            <div className="livo-field">
              <label htmlFor="login-email">
                Địa chỉ email
              </label>

              <div className="livo-input-wrap">
                <Mail size={19} />

                <input
                  id="login-email"
                  type="email"
                  required
                  autoComplete="username"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                />
              </div>
            </div>

            {/* PASSWORD */}
            <div className="livo-field">
              <label htmlFor="login-password">
                Mật khẩu
              </label>

              <div className="livo-input-wrap">
                <LockKeyhole size={19} />

                <input
                  id="login-password"
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Nhập mật khẩu"
                />

                <button
                  type="button"
                  className="livo-password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={
                    showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"
                  }
                >
                  {showPassword ? (
                    <EyeOff size={19} />
                  ) : (
                    <Eye size={19} />
                  )}
                </button>
              </div>
            </div>

            {/* ERROR */}
            {error && (
              <div className="livo-login-error" role="alert">
                {error}
              </div>
            )}

            {/* LOGIN BUTTON */}
            <button
              className="livo-submit-button"
              type="submit"
              disabled={loading}
            >
              {loading ? "Đang đăng nhập..." : "Đăng nhập"}

              {!loading && <ArrowRight size={19} />}
            </button>

          </form>

          <div className="livo-login-bottom">
            © 2026 HATI LIVING. All rights reserved.
          </div>

        </div>
      </section>

      {/* RESPONSIVE STYLES */}
      <style jsx global>{`
        * {
          box-sizing: border-box;
        }

        .livo-login-page {
          min-height: 100vh;
          min-height: 100svh;
          display: grid;
          grid-template-columns: 1fr 1fr;
          background: #f5f7fa;
          font-family: var(--font-inter), sans-serif;
        }

        .livo-login-visual {
          background: #142033;
          color: white;
          padding: clamp(35px, 6vw, 90px);
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          min-height: 100%;
        }

        .livo-visual-badge {
          font-size: 11px;
          letter-spacing: 2px;
          font-weight: 700;
          color: #FF8B50;
        }

        .livo-visual-hero {
          max-width: 520px;
          margin: auto 0;
        }

        .livo-orange-line {
          width: 48px;
          height: 4px;
          background: #b54b00;
          border-radius: 10px;
          margin-bottom: 28px;
        }

        .livo-visual-hero h1 {
          font-size: clamp(34px, 4vw, 54px);
          line-height: 1.2;
          font-weight: 800;
          letter-spacing: -1.5px;
          margin: 0;
        }

        .livo-visual-hero h1 span {
          color: #FF7A36;
        }

        .livo-visual-hero p {
          color: #C3CEE0;
          font-size: 15px;
          line-height: 1.9;
          margin-top: 25px;
          max-width: 410px;
        }

        .livo-visual-features {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          margin-top: 35px;
        }

        .livo-visual-features div {
          border: 1px solid rgba(255,255,255,0.15);
          padding: 10px 13px;
          border-radius: 10px;
          color: #E1E8F3;
          font-size: 12px;
        }

        .livo-visual-footer {
          color: #8998B2;
          font-size: 11px;
          letter-spacing: 1px;
        }

        .livo-login-form-side {
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 45px;
          min-width: 0;
        }

        .livo-login-box {
          width: 100%;
          max-width: 440px;
          background: #FFFFFF;
          padding: clamp(28px, 4vw, 48px);
          border-radius: 26px;
          border: 1px solid #EDF0F4;
          box-shadow: 0 18px 55px rgba(20, 32, 51,0.06);
        }

        .livo-logo-wrap {
          display: flex;
          justify-content: center;
          align-items: center;
          margin-bottom: 28px;
        }

        .livo-login-logo {
          display: block;
          width: 116px;
          height: auto;
        }

        .livo-login-heading {
          margin-bottom: 28px;
        }

        .livo-login-kicker {
          font-size: 10px;
          letter-spacing: 2px;
          color: #b54b00;
          font-weight: 800;
          margin-bottom: 10px;
        }

        .livo-login-heading h2 {
          color: #142033;
          font-size: 28px;
          font-weight: 800;
          margin: 0;
          letter-spacing: -0.8px;
        }

        .livo-login-heading p {
          color: #64748B;
          font-size: 13px;
          line-height: 1.6;
          margin-top: 10px;
        }

        .livo-field {
          margin-bottom: 20px;
        }

        .livo-field label {
          display: block;
          color: #142033;
          font-size: 13px;
          font-weight: 700;
          margin-bottom: 9px;
        }

        .livo-input-wrap {
          display: flex;
          align-items: center;
          gap: 11px;
          height: 52px;
          padding: 0 14px;
          border: 1px solid #E2E8F0;
          border-radius: 12px;
          background: #FAFBFD;
          color: #94A3B8;
          transition: 0.2s;
        }

        .livo-input-wrap:focus-within {
          border-color: #b54b00;
          background: #FFFFFF;
          box-shadow: 0 0 0 3px rgba(245, 124, 0,0.08);
        }

        .livo-input-wrap input {
          flex: 1;
          width: 100%;
          min-width: 0;
          height: 100%;
          border: none;
          outline: none;
          background: transparent;
          color: #142033;
          font-size: 14px;
        }

        .livo-input-wrap input::placeholder {
          color: #AAB3C2;
        }

        .livo-password-toggle {
          display: flex;
          align-items: center;
          justify-content: center;
          border: none;
          background: transparent;
          color: #64748B;
          cursor: pointer;
          padding: 5px;
        }

        .livo-login-error {
          padding: 12px;
          margin-bottom: 16px;
          border-radius: 10px;
          background: #FEF2F2;
          border: 1px solid #FECACA;
          color: #B91C1C;
          font-size: 13px;
        }

        .livo-submit-button {
          width: 100%;
          height: 53px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          background: #b54b00;
          color: white;
          border: none;
          border-radius: 12px;
          font-size: 15px;
          font-weight: 800;
          cursor: pointer;
          transition: 0.2s;
          margin-top: 8px;
        }

        .livo-submit-button:hover:not(:disabled) {
          background: #E94F00;
          transform: translateY(-1px);
        }

        .livo-submit-button:disabled {
          opacity: 0.65;
          cursor: not-allowed;
        }

        .livo-login-divider {
          display: flex;
          align-items: center;
          gap: 13px;
          margin: 24px 0;
        }

        .livo-login-divider span {
          height: 1px;
          background: #E8ECF2;
          flex: 1;
        }

        .livo-login-divider small {
          font-size: 10px;
          color: #94A3B8;
          font-weight: 700;
          letter-spacing: 1px;
        }

        .livo-guest-button {
          width: 100%;
          min-height: 52px;
          padding: 0 14px;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          border: 1px solid #DCE2EA;
          border-radius: 12px;
          background: #FFFFFF;
          color: #142033;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          transition: 0.2s;
        }

        .livo-guest-button:hover {
          border-color: #142033;
          background: #f5f7fa;
        }

        .livo-guest-button svg:last-child {
          margin-left: auto;
        }

        .livo-guest-note {
          text-align: center;
          color: #94A3B8;
          font-size: 11px;
          margin: 12px 0 0;
        }

        .livo-login-bottom {
          text-align: center;
          margin-top: 30px;
          color: #A0AABA;
          font-size: 10px;
        }

        @media (max-width: 850px) {
          .livo-login-page {
            grid-template-columns: 1fr;
          }

          .livo-login-visual {
            display: none;
          }

          .livo-login-form-side {
            min-height: 100vh;
            min-height: 100svh;
            padding: 20px 16px;
          }

          .livo-login-box {
            max-width: 460px;
            padding: 30px 24px;
            border-radius: 22px;
          }
        }

        @media (max-width: 380px) {
          .livo-login-box {
            padding: 25px 18px;
          }

          .livo-login-heading h2 {
            font-size: 25px;
          }

          .livo-login-logo {
            width: 105px;
          }
        }
      
        /* LIVO LOGIN REFINEMENT V4 */

        .livo-login-page {
          font-family: var(--font-inter), sans-serif !important;
        }

        .livo-login-visual {
          padding: clamp(32px, 4.8vw, 80px);
        }

        .livo-visual-hero {
          max-width: 100%;
        }

        .livo-visual-hero h1 {
          font-size: clamp(30px, 3.2vw, 52px) !important;
          font-weight: 700 !important;
          line-height: 1.25 !important;
          letter-spacing: -1.3px !important;
          text-wrap: balance;
        }

        .livo-visual-hero h1 span {
          display: block;
          margin-top: 5px;
        }

        .livo-visual-hero p {
          font-size: 15px;
          line-height: 1.85;
          max-width: 480px;
        }

        .livo-visual-features {
          margin-top: 26px;
        }

        .livo-orange-line {
          margin-bottom: 22px;
        }

        .livo-login-form-side {
          padding: 24px;
        }

        .livo-login-box {
          max-width: 460px;
          padding: 30px 36px;
          border-radius: 24px;
        }

        .livo-logo-wrap {
          margin-bottom: 20px;
        }

        .livo-login-logo {
          width: 150px !important;
          max-width: 150px !important;
          height: auto !important;
        }

        .livo-login-heading {
          margin-bottom: 22px;
        }

        .livo-login-kicker {
          font-size: 10px;
          font-weight: 600;
          letter-spacing: 1.6px;
          margin-bottom: 8px;
        }

        .livo-login-heading h2 {
          font-size: 27px;
          font-weight: 700 !important;
          line-height: 1.4;
          letter-spacing: -0.8px;
        }

        .livo-login-heading p {
          font-size: 13px;
          line-height: 1.7;
          margin: 7px 0 0;
        }

        .livo-field {
          margin-bottom: 16px;
        }

        .livo-field label {
          font-size: 14px;
          font-weight: 600 !important;
          margin-bottom: 8px;
        }

        .livo-input-wrap {
          height: 50px;
        }

        .livo-input-wrap input {
          font-size: 15px;
          font-weight: 400;
        }

        .livo-input-wrap input::placeholder {
          color: #64748B;
        }

        .livo-submit-button {
          height: 50px;
          font-size: 15px;
          font-weight: 600 !important;
          margin-top: 4px;
        }

        .livo-login-divider {
          margin: 18px 0;
        }

        .livo-guest-button {
          min-height: 48px;
          font-size: 13px;
          font-weight: 600 !important;
        }

        .livo-guest-note {
          font-size: 11px;
          color: #64748B;
          line-height: 1.6;
          margin-top: 10px;
        }

        .livo-login-bottom {
          margin-top: 20px;
          font-size: 10px;
          color: #64748B;
        }

        @media (max-width: 850px) {
          .livo-login-form-side {
            padding: 20px 16px;
          }

          .livo-login-box {
            padding: 24px;
          }

          .livo-login-logo {
            width: 130px !important;
            max-width: 130px !important;
          }

          .livo-login-heading h2 {
            font-size: 25px;
          }

          .livo-input-wrap input {
            font-size: 16px !important;
          }
        }

        @media (max-width: 380px) {
          .livo-login-box {
            padding: 22px 18px;
          }

          .livo-login-heading h2 {
            font-size: 22px;
          }
        }
`}</style>
    </main>
  );
}


