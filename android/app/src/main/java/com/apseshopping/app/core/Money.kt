package com.apseshopping.app.core

import android.icu.text.DecimalFormatSymbols
import android.icu.text.NumberFormat
import android.icu.util.Currency
import java.math.BigDecimal
import java.math.RoundingMode
import java.util.Locale

/**
 * Formats integer minor units (paise, cents) with the currency and locale the server gives in GET /config.
 * There is no default currency on purpose: without configuration the app must not guess one.
 */
class MoneyFormatter(currencyCode: String, localeTag: String) {
    private val currency: Currency = Currency.getInstance(currencyCode)
    private val locale: Locale = Locale.forLanguageTag(localeTag)
    private val symbols = DecimalFormatSymbols.getInstance(locale)

    val symbol: String get() = currency.getSymbol(locale)

    /** [currencyCode] is the currency on the record itself, when it has one. */
    fun format(minor: Long, currencyCode: String? = null): String {
        val unit = currencyCode?.let { runCatching { Currency.getInstance(it) }.getOrNull() } ?: currency
        val digits = unit.defaultFractionDigits
        val amount = BigDecimal.valueOf(minor, digits)
        val whole = amount.stripTrailingZeros().scale() <= 0
        return NumberFormat.getCurrencyInstance(locale).apply {
            this.currency = unit
            maximumFractionDigits = digits
            minimumFractionDigits = if (whole) 0 else digits
        }.format(amount)
    }

    /** An amount as someone would type it, ready to edit. [parse] reads it back. */
    fun editable(minor: Long): String =
        BigDecimal.valueOf(minor, currency.defaultFractionDigits).toPlainString().replace('.', symbols.decimalSeparator)

    /**
     * Reads a typed amount, such as "1,250.50", into minor units. Null when it is not a valid amount.
     * Separators must be where the locale puts them: "12,50" is 12.50 in Germany, and never 1,250 anywhere.
     */
    fun parse(text: String): Long? {
        val group = Regex.escape(symbols.groupingSeparator.toString())
        val decimal = Regex.escape(symbols.decimalSeparator.toString())
        val match = Regex("(\\d+|\\d{1,3}(?:$group\\d{2,3})*$group\\d{3})(?:$decimal(\\d*))?")
            .matchEntire(text.filterNot { it.isWhitespace() }) ?: return null
        val (whole, fraction) = match.destructured
        val digits = currency.defaultFractionDigits
        return runCatching {
            BigDecimal("${whole.filter(Char::isDigit)}.${fraction.ifEmpty { "0" }}")
                .setScale(digits, RoundingMode.UNNECESSARY).movePointRight(digits).longValueExact()
        }.getOrNull()
    }
}
