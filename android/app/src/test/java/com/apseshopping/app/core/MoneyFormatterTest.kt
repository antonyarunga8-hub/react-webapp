package com.apseshopping.app.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner

@RunWith(RobolectricTestRunner::class)
class MoneyFormatterTest {
    private val rupees = MoneyFormatter("INR", "en-IN")

    /** Some locales put a no-break space between symbol and number. Android's number formats are used, as on a device. */
    private fun String.plain() = replace('\u00A0', ' ').replace('\u202F', ' ')

    @Test
    fun `groups rupees the Indian way and drops empty paise`() {
        assertEquals("₹2,499", rupees.format(249_900))
        assertEquals("₹1,50,060.01", rupees.format(15_006_001))
        assertEquals("₹0", rupees.format(0))
    }

    @Test
    fun `shows both digits when there are paise`() = assertEquals("₹1,999.20", rupees.format(199_920))

    @Test
    fun `keeps amounts beyond the range of a double exact`() =
        assertEquals("₹9,00,71,99,25,47,409.93", rupees.format(900_719_925_474_0993))

    @Test
    fun `uses the number of digits each currency has`() {
        assertEquals("¥1,500", MoneyFormatter("JPY", "en-US").format(1_500))
        assertEquals("Ksh 1,500.50", MoneyFormatter("KES", "en-KE").format(150_050).plain())
        assertEquals("1.234,50 €", MoneyFormatter("EUR", "de-DE").format(123_450).plain())
    }

    @Test
    fun `prefers the currency on the record over the market currency`() = assertEquals("$12", rupees.format(1_200, "USD"))

    @Test
    fun `reads typed amounts into minor units`() {
        assertEquals(125_050L, rupees.parse("1,250.50"))
        assertEquals(500L, rupees.parse(" 5 "))
        assertEquals(1_500L, MoneyFormatter("JPY", "ja-JP").parse("1500"))
    }

    @Test
    fun `reads separators the way the locale writes them`() {
        val euros = MoneyFormatter("EUR", "de-DE")
        assertEquals(1_250L, euros.parse("12,50"))
        assertEquals(125_050L, euros.parse("1.250,50"))
        assertNull("a decimal point is not a group", euros.parse("12.50"))
        assertNull(rupees.parse("12,50"))
        assertEquals(15_006_001L, rupees.parse("1,50,060.01"))
        for (money in listOf(euros, rupees)) assertEquals(125_050L, money.parse(money.editable(125_050)))
    }

    @Test
    fun `refuses anything that is not an exact amount`() {
        for (text in listOf("", ".5", "abc", "-5", "1.234", "1.2.3", "5e3", "99999999999999999999")) assertNull(text, rupees.parse(text))
    }
}
