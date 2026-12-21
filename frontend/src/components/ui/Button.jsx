import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";

const VARIANTS = {
  primary: "bg-forest text-white hover:bg-forest-dark shadow-sm",
  secondary: "bg-white text-forest border border-line hover:border-sage hover:bg-sage-lighter",
  soft: "bg-sage-light text-forest hover:bg-sage/50",
  gold: "bg-gold text-forest-dark hover:bg-gold/85 shadow-sm",
  ghost: "text-forest hover:bg-sage-lighter",
  danger: "bg-danger text-white hover:bg-danger/90",
  "danger-ghost": "text-danger hover:bg-danger-light",
};

const SIZES = {
  sm: "h-9 px-3.5 text-sm gap-1.5 rounded-xl",
  md: "h-11 px-5 text-sm gap-2 rounded-xl",
  lg: "h-12 px-6 text-[15px] gap-2 rounded-2xl",
  icon: "size-10 rounded-xl justify-center",
};

export function Button({ variant = "primary", size = "md", loading = false, icon: Icon, iconRight: IconRight, to, className = "", children, disabled, ...props }) {
  const classes = `inline-flex items-center justify-center font-semibold transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50 ${VARIANTS[variant]} ${SIZES[size]} ${className}`;
  const content = (
    <>
      {loading ? <Loader2 className="size-4 animate-spin" /> : Icon && <Icon className="size-4 shrink-0" />}
      {children}
      {IconRight && !loading && <IconRight className="size-4 shrink-0" />}
    </>
  );
  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {content}
      </Link>
    );
  }
  return (
    <button className={classes} disabled={disabled || loading} {...props}>
      {content}
    </button>
  );
}
