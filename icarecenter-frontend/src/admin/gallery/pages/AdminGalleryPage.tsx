import { Image as ImageIcon, Loader2, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { AdminPageHeader } from "@/admin/components/AdminPageHeader";
import { DashboardSkeleton } from "@/admin/components/DashboardSkeleton";
import {
  FORM_LABELS,
  GALLERY_STORAGE_BUCKET,
  getDialogDescription,
  getSubtitle,
  isGalleryFull,
  MAX_GALLERY_IMAGES,
  UI_TEXT,
} from "@/admin/gallery/gallery.constants";
import { useGallery, useGalleryMutations } from "@/domains/gallery/hooks/useGallery";
import type { GalleryImage } from "@/domains/gallery/model/gallery.types";
import { storageService } from "@/infrastructure/supabase/storage";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/shared/components/ui/alert-dialog";
import { Button } from "@/shared/components/ui/button";
import { Card, CardContent } from "@/shared/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/shared/components/ui/dialog";
import { Input } from "@/shared/components/ui/input";
import { Label } from "@/shared/components/ui/label";
import { Progress } from "@/shared/components/ui/progress";
import { Textarea } from "@/shared/components/ui/textarea";
import { useToast } from "@/shared/components/ui/use-toast";

export function AdminGalleryPage() {
  const { data: images, isLoading } = useGallery();
  const { uploadImage, deleteImage } = useGalleryMutations();
  const { toast } = useToast();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [imageToDelete, setImageToDelete] = useState<GalleryImage | null>(null);

  // Form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setSelectedFile(null);
    setIsUploading(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }

    if (!file.type.startsWith("image/")) {
      toast({
        title: UI_TEXT.uploadError.title,
        description: "Please select an image file",
        variant: "destructive",
      });
      e.target.value = "";
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!(selectedFile && title)) {
      return;
    }

    if (isGalleryFull(images?.length || 0)) {
      toast({
        title: UI_TEXT.limitReached.title,
        description: UI_TEXT.limitReached.description,
        variant: "destructive",
      });
      return;
    }

    try {
      setIsUploading(true);

      const { publicUrl } = await storageService.uploadImage({
        file: selectedFile,
        bucket: GALLERY_STORAGE_BUCKET,
      });

      await uploadImage.mutateAsync({
        title,
        description: description || null,
        image_url: publicUrl,
      });

      toast({
        title: UI_TEXT.uploadSuccess.title,
        description: UI_TEXT.uploadSuccess.description,
      });

      setIsDialogOpen(false);
      resetForm();
    } catch {
      toast({
        title: UI_TEXT.uploadError.title,
        description: UI_TEXT.uploadError.description,
        variant: "destructive",
      });
    } finally {
      setIsUploading(false);
    }
  };

  const confirmDelete = async () => {
    if (!imageToDelete) return;
    try {
      const fileName = imageToDelete.image_url.split("/").at(-1);

      await deleteImage.mutateAsync(imageToDelete.id);

      if (fileName) {
        await storageService.deleteFile(GALLERY_STORAGE_BUCKET, fileName);
      }

      toast({
        title: UI_TEXT.deleteSuccess.title,
        description: UI_TEXT.deleteSuccess.description,
      });
    } catch {
      toast({
        title: UI_TEXT.deleteError.title,
        description: UI_TEXT.deleteError.description,
        variant: "destructive",
      });
    } finally {
      setImageToDelete(null);
    }
  };

  if (isLoading) {
    return <DashboardSkeleton cards={3} rows={2} showStatCards={false} />;
  }

  const imageCount = images?.length || 0;
  const capacityPercent = Math.min(
    100,
    Math.round((imageCount / MAX_GALLERY_IMAGES) * 100)
  );

  return (
    <div className="space-y-6 pb-6">
      <AdminPageHeader
        actions={
          <Dialog
            onOpenChange={(open) => {
              setIsDialogOpen(open);
              if (!open) resetForm();
            }}
            open={isDialogOpen}
          >
            <DialogTrigger asChild>
              <Button
                className="w-full sm:w-auto"
                disabled={isGalleryFull(imageCount)}
              >
                <Plus className="mr-2 h-4 w-4" />
                {UI_TEXT.addButton}
              </Button>
            </DialogTrigger>
            <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-xl">
              <DialogHeader>
                <DialogTitle className="font-display text-xl">
                  {UI_TEXT.dialogTitle}
                </DialogTitle>
                <DialogDescription>
                  {getDialogDescription(imageCount)}
                </DialogDescription>
              </DialogHeader>
              <form className="space-y-4" onSubmit={handleUpload}>
                <div className="space-y-1.5">
                  <Label htmlFor="title">{FORM_LABELS.title}</Label>
                  <Input
                    id="title"
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder={FORM_LABELS.titlePlaceholder}
                    required
                    value={title}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="description">
                    {FORM_LABELS.description}
                  </Label>
                  <Textarea
                    id="description"
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder={FORM_LABELS.descriptionPlaceholder}
                    rows={3}
                    value={description}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="image">{FORM_LABELS.imageFile}</Label>
                  <Input
                    accept="image/*"
                    id="image"
                    onChange={handleFileChange}
                    ref={fileInputRef}
                    required
                    type="file"
                  />
                </div>
                <DialogFooter className="gap-2">
                  <Button
                    className="w-full sm:w-auto"
                    disabled={isUploading}
                    type="submit"
                  >
                    {isUploading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        {FORM_LABELS.uploadingButton}
                      </>
                    ) : (
                      FORM_LABELS.uploadButton
                    )}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        }
        badge={`${imageCount} / ${MAX_GALLERY_IMAGES} photos`}
        description={getSubtitle(imageCount)}
        icon={ImageIcon}
        title={UI_TEXT.title}
      />

      {/* Capacity Progress Bar */}
      <Card className="border-border/70 shadow-xs">
        <CardContent className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-0.5">
            <p className="font-medium text-sm">Gallery Storage Capacity</p>
            <p className="text-muted-foreground text-xs">
              {imageCount} of {MAX_GALLERY_IMAGES} curated community photos
              published.
            </p>
          </div>
          <div className="flex w-full items-center gap-3 sm:w-56">
            <Progress className="h-2" value={capacityPercent} />
            <span className="shrink-0 font-medium text-xs tabular-nums">
              {capacityPercent}%
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Gallery Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {images?.map((image) => (
          <Card
            className="group overflow-hidden border-border/70 shadow-xs transition-all duration-200 hover:border-primary/30 hover:shadow-sm"
            key={image.id}
          >
            <div className="relative aspect-video overflow-hidden bg-muted">
              <img
                alt={image.title}
                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                height={720}
                src={image.image_url}
                width={1280}
              />
              <div className="absolute top-2.5 right-2.5 md:opacity-0 md:transition-opacity md:group-hover:opacity-100">
                <Button
                  aria-label={`Delete ${image.title}`}
                  className="h-8 gap-1.5 shadow-sm"
                  onClick={() => setImageToDelete(image)}
                  size="sm"
                  variant="destructive"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span className="text-xs">{FORM_LABELS.deleteButton}</span>
                </Button>
              </div>
            </div>
            <CardContent className="p-4">
              <h3 className="truncate font-display font-semibold text-base">
                {image.title}
              </h3>
              {!!image.description && (
                <p className="mt-1 line-clamp-2 text-muted-foreground text-xs sm:text-sm">
                  {image.description}
                </p>
              )}
            </CardContent>
          </Card>
        ))}

        {(!images || images.length === 0) && (
          <div className="col-span-full rounded-xl border-2 border-border/70 border-dashed bg-card/60 py-14 text-center">
            <ImageIcon className="mx-auto mb-3 h-10 w-10 text-muted-foreground/60" />
            <h3 className="font-medium text-base text-foreground">
              {UI_TEXT.emptyState.heading}
            </h3>
            <p className="mt-1 text-muted-foreground text-xs sm:text-sm">
              {UI_TEXT.emptyState.description}
            </p>
          </div>
        )}
      </div>

      <AlertDialog
        onOpenChange={(open) => !open && setImageToDelete(null)}
        open={!!imageToDelete}
      >
        <AlertDialogContent className="w-[calc(100%-2rem)] max-w-md rounded-xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete gallery photo?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove &quot;{imageToDelete?.title}&quot;
              from the church gallery.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={confirmDelete}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
