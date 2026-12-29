package com.apseshopping.app.data.api

import kotlinx.serialization.json.JsonObject
import okhttp3.ResponseBody
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.HTTP
import retrofit2.http.Header
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.PUT
import retrofit2.http.Path
import retrofit2.http.Query
import retrofit2.http.QueryMap
import retrofit2.http.Streaming

/** The shared backend. See docs/API.md in the repository for the contract. */
interface ApseApi {
    // Public catalogue
    @GET("config") suspend fun config(): AppConfig
    @GET("products") suspend fun products(@QueryMap query: Map<String, String>): ProductPage
    @GET("products/{key}") suspend fun product(@Path("key") key: String): Product
    @GET("categories") suspend fun categories(): Items<Category>
    @GET("search/suggestions") suspend fun suggestions(@Query("q") q: String): Suggestions
    @GET("content") suspend fun content(@Query("type") types: String): Items<ContentItem>
    @POST("products/{id}/reviews") suspend fun reviewProduct(@Path("id") id: String, @Body body: ReviewRequest)

    // Sign-in and account
    @POST("auth/login") suspend fun login(@Body body: LoginRequest): AuthResponse
    @POST("auth/register") suspend fun register(@Body body: RegisterRequest): AuthResponse
    @POST("auth/logout") suspend fun logout()
    @POST("auth/forgot-password") suspend fun forgotPassword(@Body body: EmailRequest): MessageResponse
    @POST("auth/resend-verification") suspend fun resendVerification()
    @POST("auth/change-password") suspend fun changePassword(@Body body: ChangePasswordRequest)
    @GET("me") suspend fun me(): MeResponse
    @PATCH("me") suspend fun updateMe(@Body body: JsonObject)
    @GET("me/sessions") suspend fun sessions(): Items<DeviceSession>
    @DELETE("me/sessions/{id}") suspend fun endSession(@Path("id") id: String)
    @GET("me/addresses") suspend fun addresses(): Items<SavedAddress>
    @POST("me/addresses") suspend fun saveAddress(@Body body: NewAddress): SavedAddress
    @DELETE("me/addresses/{id}") suspend fun deleteAddress(@Path("id") id: String)
    @GET("me/invoices") suspend fun invoices(): Items<Invoice>
    @GET("me/notifications") suspend fun notifications(@Query("limit") limit: Int = 50): NotificationPage
    @POST("me/notifications/read") suspend fun markRead(@Body body: ReadRequest)
    @GET("me/notification-preferences") suspend fun preferences(): NotificationPreferences
    @PUT("me/notification-preferences") suspend fun setPreference(@Body body: PreferenceChange)
    @POST("me/devices") suspend fun registerDevice(@Body body: DeviceToken)
    @HTTP(method = "DELETE", path = "me/devices", hasBody = true) suspend fun removeDevice(@Body body: DeviceToken)
    @Streaming @GET("me/data-export") suspend fun exportData(): ResponseBody
    @POST("me/deletion-request") suspend fun requestDeletion(@Body body: DeletionRequest)
    @GET("business-account") suspend fun businessAccount(): BusinessAccountResponse
    @POST("business-account") suspend fun applyForBusiness(@Body body: BusinessApplication)

    // Cart, wishlist and checkout
    @GET("cart") suspend fun cart(@Query("channel") channel: String, @Query("promo") promo: String?): Quote
    @POST("cart/quote") suspend fun quote(@Body body: QuoteRequest): Quote
    @PUT("cart/items/{variantId}") suspend fun setCartItem(@Path("variantId") variantId: String, @Body body: QtyRequest)
    @POST("cart/merge") suspend fun mergeCart(@Body body: MergeRequest)
    @GET("wishlist") suspend fun wishlist(): WishlistIds
    @PUT("wishlist/{id}") suspend fun saveToWishlist(@Path("id") id: String)
    @DELETE("wishlist/{id}") suspend fun removeFromWishlist(@Path("id") id: String)
    @POST("checkout") suspend fun checkout(@Header("Idempotency-Key") key: String, @Body body: CheckoutRequest): CheckoutResponse

    // Orders and payments
    @GET("orders") suspend fun orders(@Query("limit") limit: Int, @Query("offset") offset: Int): Items<OrderSummary>
    @GET("orders/{id}") suspend fun order(@Path("id") id: String): Order
    @POST("orders/{id}/cancel") suspend fun cancelOrder(@Path("id") id: String, @Body body: ReasonRequest): Order
    @POST("orders/{id}/pay") suspend fun payOrder(@Path("id") id: String, @Body body: PayRequest): Payment
    @POST("orders/items/{id}/return") suspend fun requestReturn(@Path("id") itemId: String, @Body body: ReturnRequest)
    @POST("invoices/{id}/pay") suspend fun payInvoice(@Path("id") id: String, @Body body: PayRequest): Payment
    @GET("payments/{id}") suspend fun payment(@Path("id") id: String): Payment

    // Services and bookings
    @GET("services") suspend fun services(@Query("q") q: String?): Items<Service>
    @GET("services/{slug}") suspend fun service(@Path("slug") slug: String): Service
    @GET("services/{slug}/slots") suspend fun slots(@Path("slug") slug: String, @Query("date") date: String): SlotPage
    @POST("services/{slug}/book") suspend fun book(@Path("slug") slug: String, @Body body: BookRequest): Booking
    @GET("bookings") suspend fun bookings(@Query("limit") limit: Int = 100): Items<Booking>
    @GET("bookings/{id}") suspend fun booking(@Path("id") id: String): Booking
    @POST("bookings/{id}/messages") suspend fun messageBooking(@Path("id") id: String, @Body body: BodyRequest)
    @POST("bookings/{id}/cancel") suspend fun cancelBooking(@Path("id") id: String)
    @POST("bookings/{id}/review") suspend fun reviewBooking(@Path("id") id: String, @Body body: ReviewRequest)

    // Quotation requests
    @GET("rfqs") suspend fun rfqs(@Query("limit") limit: Int = 100): Items<RfqSummary>
    @POST("rfqs") suspend fun createRfq(@Body body: NewRfq): RfqSummary
    @GET("rfqs/{id}") suspend fun rfq(@Path("id") id: String): Rfq
    @POST("rfqs/{id}/messages") suspend fun messageRfq(@Path("id") id: String, @Body body: BodyRequest)
    @POST("rfqs/{id}/quotations") suspend fun counterOffer(@Path("id") id: String, @Body body: CounterOffer)
    @POST("rfqs/{id}/confirm-delivery") suspend fun confirmRfqDelivery(@Path("id") id: String)
    @POST("rfqs/{id}/cancel") suspend fun cancelRfq(@Path("id") id: String)
    @POST("quotations/{id}/accept") suspend fun acceptQuotation(@Path("id") id: String): AcceptedQuotation

    // Support
    @GET("tickets") suspend fun tickets(@Query("limit") limit: Int = 100): Items<TicketSummary>
    @POST("tickets") suspend fun createTicket(@Body body: NewTicket): CreatedTicket
    @GET("tickets/{id}") suspend fun ticket(@Path("id") id: String): Ticket
    @POST("tickets/{id}/messages") suspend fun replyToTicket(@Path("id") id: String, @Body body: BodyRequest)
    @POST("tickets/{id}/feedback") suspend fun rateTicket(@Path("id") id: String, @Body body: FeedbackRequest)

    // Seller orders
    @GET("vendor/r/fulfilment") suspend fun fulfilment(
        @Query("status") status: String?,
        @Query("limit") limit: Int,
        @Query("offset") offset: Int,
    ): Items<Fulfilment>
    @GET("vendor/r/fulfilment/{id}") suspend fun fulfilmentDetail(@Path("id") id: String): FulfilmentDetail
    @POST("vendor/r/fulfilment/{id}/actions/{action}") suspend fun fulfilmentAction(
        @Path("id") id: String,
        @Path("action") action: String,
        @Body body: Map<String, String>,
    )
}
