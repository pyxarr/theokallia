'use client'

import { ChevronLeft, Package } from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { useOrders } from '@/lib/hooks/use-orders'
import { useAuthStore } from '@/lib/stores/auth-store'
import { Button } from '@/components/ui/button'
import OrderItem from '@/components/orders/order-item'

const PAGE_SIZE = 10

export default function OrdersPage() {
  const { isAuthenticated } = useAuthStore()
  const { data: orders, isLoading } = useOrders(isAuthenticated)
  const [page, setPage] = useState(1)

  const orderList = useMemo(() => orders ?? [], [orders])
  const totalPages = Math.max(1, Math.ceil(orderList.length / PAGE_SIZE))
  const currentPageOrders = useMemo(
    () =>
      orderList.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    [orderList, page],
  )

  if (isLoading && isAuthenticated) {
    return (
      <div className="min-h-screen w-full bg-white px-20 pt-10 flex flex-col items-center justify-center">
        <Package size={48} className="text-gray-300 mb-6" />
        <p className="text-gray-500 font-cormorant-garamond text-xl">
          Loading your orders…
        </p>
      </div>
    )
  }

  return (
    <div className="min-h-screen w-full bg-white px-20 pt-10">
      <div className="mb-12 flex items-baseline gap-4">
        <h1 className="font-le-jour text-6xl tracking-wide uppercase">
          My Orders
        </h1>
      </div>

      {orderList.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-32 text-center">
          <Package size={64} className="text-gray-300 mb-6" />
          <p className="text-xl text-gray-600 mb-8 font-cormorant-garamond">
            You haven&apos;t placed any orders yet.
          </p>
          <Link href="/shop">
            <button className="bg-[#7E22CE] px-8 py-3 text-sm tracking-widest text-white uppercase rounded-none hover:bg-purple-700">
              Start Shopping
            </button>
          </Link>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-6">
            {currentPageOrders.map((order) => (
              <OrderItem key={order.id} order={order} />
            ))}
          </div>

          {totalPages > 1 && (
            <div className="mt-10 flex items-center justify-center gap-2">
              <Button
                variant="outline"
                disabled={page === 1}
                onClick={() => setPage(page - 1)}
                className="px-4 py-2 text-sm font-normal"
              >
                Prev
              </Button>
              <span className="text-sm font-cormorant-garamond text-gray-600">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="outline"
                disabled={page === totalPages}
                onClick={() => setPage(page + 1)}
                className="px-4 py-2 text-sm font-normal"
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}

      <div className="mt-16 mb-10">
        <Link
          href="/profile"
          className="flex items-center gap-1 font-le-jour text-base tracking-widest uppercase"
        >
          <ChevronLeft size={24} />
          Back to Profile
        </Link>
      </div>
    </div>
  )
}
