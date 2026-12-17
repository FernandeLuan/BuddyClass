import type { ReactNode } from "react";
import { useLanguage } from "../../i18n/LanguageProvider";

type FormFieldProps = {
  label: string;
  htmlFor: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  className?: string;
  children: ReactNode;
};

export function FormField({ label, htmlFor, hint, error, optional = false, className = "", children }: FormFieldProps) {
  const { t } = useLanguage();
  return (
    <div className={("form-field " + className).trim()}>
      <label htmlFor={htmlFor}>
        {label}
        {optional ? <span className="form-field__optional">Opcional</span> : null}
      </label>
      {children}
      {hint ? <small className="form-field__hint" id={htmlFor + "-hint"}>{t(hint)}</small> : null}
      {error ? <small className="form-field__error" id={htmlFor + "-error"} role="alert">{t(error)}</small> : null}
    </div>
  );
}