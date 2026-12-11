import { Sailboat } from "lucide-react";
export default function Brand() {
  return (
    <div className="brand">
      <span className="brand-mark">
        <Sailboat size={27} strokeWidth={1.8} />
      </span>
      <span>
        TourFund<small>TOUR FUND MANAGER</small>
      </span>
    </div>
  );
}
