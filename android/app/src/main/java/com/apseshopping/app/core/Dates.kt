package com.apseshopping.app.core

import java.time.Instant
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale

object Dates {
    fun instant(iso: String?): Instant? = iso?.let { runCatching { OffsetDateTime.parse(it).toInstant() }.getOrNull() }

    fun date(iso: String?): String {
        val zoned = instant(iso)?.atZone(ZoneId.systemDefault())?.toLocalDate()
        val date = zoned ?: iso?.let { runCatching { LocalDate.parse(it.take(10)) }.getOrNull() }
        return date?.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM)).orEmpty()
    }

    fun dateTime(iso: String?, zone: ZoneId = ZoneId.systemDefault()): String = instant(iso)?.let { dateTime(it, zone) }.orEmpty()

    fun dateTime(at: Instant, zone: ZoneId = ZoneId.systemDefault()): String =
        at.atZone(zone).format(DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM, FormatStyle.SHORT))

    fun time(iso: String?, zone: ZoneId): String =
        instant(iso)?.atZone(zone)?.format(DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT)).orEmpty()

    fun weekday(sundayBased: Int): String =
        java.time.DayOfWeek.of(if (sundayBased == 0) 7 else sundayBased)
            .getDisplayName(java.time.format.TextStyle.FULL, Locale.getDefault())
}
