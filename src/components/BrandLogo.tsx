const logo = "/logo-icon.png";
import { cn } from "@/lib/utils";


interface Props {
  collapsed?: boolean;
}

export const BrandLogo = ({ collapsed = false }: Props) => {
  return (
    <div className={cn("flex items-center gap-3 transition-all duration-300", collapsed ? "px-0 justify-center" : "px-2")}>
      <div className="relative group">
        <div className="absolute -inset-0.5 bg-gradient-to-r from-primary to-primary-hover rounded-lg blur opacity-25 group-hover:opacity-50 transition duration-1000 group-hover:duration-200"></div>
        <img 
          src={logo} 
          alt="BracketDex" 
          className={cn(
            "relative rounded-lg object-contain bg-white border border-border/50 shadow-sm transition-all duration-300",
            collapsed ? "h-10 w-10" : "h-14 w-14"
          )} 
        />
      </div>
      
      {!collapsed && (
        <div className="leading-tight">
          <div className="font-black text-[18px] tracking-tight text-foreground bg-clip-text text-transparent bg-gradient-to-br from-foreground to-foreground/70">
            BRACKETDEX
          </div>
          <div className="text-[10px] text-muted-foreground font-bold uppercase tracking-[0.1em]">
            CRM & Operations
          </div>
        </div>
      )}
    </div>
  );
};

