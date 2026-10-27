'use client'

import { useState } from 'react'
import { Star } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { useCreateReview } from '@/lib/hooks/use-reviews'
import { useAuthStore } from '@/lib/stores/auth-store'
import { toast } from 'sonner'

interface ReviewDialogProps {
  slug: string
  open: boolean
  onClose: () => void
}

export default function ReviewDialog({ slug, open, onClose }: ReviewDialogProps) {
  const { isAuthenticated } = useAuthStore()
  const [rating, setRating] = useState<number | null>(null)
  const [comment, setComment] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { mutate: createReview, isPending } = useCreateReview(slug)

  const handleSubmit = () => {
    if (!rating || !comment.trim()) return
    setIsSubmitting(true)
    createReview({ rating, comment: comment.trim() }, {
      onSuccess: () => {
        toast.success('Review submitted')
        setRating(null)
        setComment('')
        setIsSubmitting(false)
        onClose()
      },
      onError: () => {
        toast.error('Failed to submit review')
        setIsSubmitting(false)
      },
    })
  }

  if (!isAuthenticated) {
    return null
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="w-full max-w-md rounded-none bg-white p-8 shadow-lg">
        <DialogTitle className="mb-2 text-center text-2xl font-normal">
          Review your purchase
        </DialogTitle>
        <DialogDescription className="text-center text-sm text-gray-600 mb-6">
          How was your experience?
        </DialogDescription>

        {/* Rating stars */}
        <div className="flex justify-center gap-2 mb-6">
          {[5, 4, 3, 2, 1].map((star) => (
            <button
              key={star}
              onClick={() => setRating(star)}
              className={`
                text-xl transition-colors
                ${rating !== null && rating >= star
                  ? 'text-[#7E22CE]'
                  : 'text-gray-300 hover:text-[#7E22CE]'}
              `}
            >
              <Star size={24} strokeWidth={1.5} />
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-2 mb-6">
          <Label className="text-sm font-normal text-gray-700">
            Comment
          </Label>
          <Textarea
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows={4}
            placeholder="Share your thoughts…"
            className="rounded-none border-gray-300"
          />
        </div>

        <div className="flex justify-end gap-3">
          <Button
            variant="outline"
            onClick={onClose}
            disabled={isPending || isSubmitting}
            className="px-6 py-3 text-sm font-normal rounded-none"
          >
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={!rating || !comment.trim() || isPending || isSubmitting}
            className="px-6 py-3 text-sm font-normal tracking-wide text-white rounded-none bg-[#7E22CE] hover:bg-purple-800 disabled:opacity-50"
          >
            {isSubmitting ? 'Submitting…' : 'Submit Review'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}
