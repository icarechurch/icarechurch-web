import { QrCode } from "lucide-react";
import { ImageUpload } from "@/shared/components/media/ImageUpload";
import { Label } from "@/shared/components/ui/label";

interface AdminGivingQRSectionProps {
  qrUrl: string;
  onQrUrlChange: (url: string) => void;
}

export const AdminGivingQRSection = ({
  qrUrl,
  onQrUrlChange,
}: AdminGivingQRSectionProps) => {
  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <QrCode className="h-4 w-4" />
        </div>
        <div>
          <Label className="font-display font-semibold text-base">
            GCash QR Code
          </Label>
          <p className="mt-0.5 text-muted-foreground text-xs sm:text-sm">
            Upload a clear QR code image that members can scan to give via GCash.
          </p>
        </div>
      </div>

      <ImageUpload
        compress={false}
        folder="giving"
        imageClassName="h-52 w-full rounded-xl border border-border/70 bg-white object-contain p-3"
        onChange={onQrUrlChange}
        showInput={false}
        value={qrUrl}
      />
    </div>
  );
};
