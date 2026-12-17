import type { ButtonHTMLAttributes, ReactNode } from "react";
import { useLanguage } from "../../i18n/LanguageProvider";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  isLoading?: boolean;
  loadingLabel?: string;
  variant?: "primary" | "secondary" | "ghost" | "danger";
};

export function Button({
  children,
  isLoading = false,
  loadingLabel = "Carregando",
  variant = "primary",
  disabled,
  className = "",
  type = "button",
  ...props
}: ButtonProps) {
  const { t } = useLanguage();
  const translatedChildren = typeof children === "string" ? t(children) : children;
  return (
    <button
      {...props}
      type={type}
      className={`ui-button ui-button--${variant} ${className}`.trim()}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
    >
      {isLoading ? <span className="ui-button__spinner" aria-hidden="true" /> : null}
      <span>{isLoading ? t(loadingLabel) : translatedChildren}</span>
    </button>
  );
}
