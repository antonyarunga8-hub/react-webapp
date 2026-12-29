package com.apseshopping.app.ui.theme

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val BrandBlue = Color(0xFF2E6DCE)
val BrandNight = Color(0xFF1A1A2E)
val BrandNavy = Color(0xFF0F3460)

private val Light = lightColorScheme(
    primary = BrandBlue,
    onPrimary = Color.White,
    primaryContainer = Color(0xFFDCE7FA),
    onPrimaryContainer = BrandNavy,
    secondary = BrandNavy,
    onSecondary = Color.White,
    secondaryContainer = Color(0xFFDDE5F0),
    onSecondaryContainer = BrandNavy,
    tertiary = Color(0xFF1B6B4A),
    onTertiary = Color.White,
    tertiaryContainer = Color(0xFFD0EEDF),
    onTertiaryContainer = Color(0xFF0A3D28),
    background = Color(0xFFF7F8FB),
    onBackground = BrandNight,
    surface = Color(0xFFF7F8FB),
    onSurface = BrandNight,
    surfaceVariant = Color(0xFFE6E9F1),
    onSurfaceVariant = Color(0xFF4A5068),
    surfaceContainerLowest = Color.White,
    surfaceContainerLow = Color.White,
    surfaceContainer = Color(0xFFF0F2F8),
    surfaceContainerHigh = Color(0xFFEAEDF5),
    surfaceContainerHighest = Color(0xFFE4E8F1),
    outline = Color(0xFF747B92),
    outlineVariant = Color(0xFFD3D8E4),
)

private val Dark = darkColorScheme(
    primary = Color(0xFFA9C7FF),
    onPrimary = Color(0xFF06305F),
    primaryContainer = Color(0xFF1C478A),
    onPrimaryContainer = Color(0xFFDCE7FA),
    secondary = Color(0xFFB9C9E4),
    onSecondary = Color(0xFF1B3150),
    secondaryContainer = Color(0xFF2B4264),
    onSecondaryContainer = Color(0xFFDDE5F0),
    tertiary = Color(0xFF9BD5B8),
    onTertiary = Color(0xFF053823),
    tertiaryContainer = Color(0xFF1C5139),
    onTertiaryContainer = Color(0xFFD0EEDF),
    background = Color(0xFF12131C),
    onBackground = Color(0xFFE4E6F0),
    surface = Color(0xFF12131C),
    onSurface = Color(0xFFE4E6F0),
    surfaceVariant = Color(0xFF33374A),
    onSurfaceVariant = Color(0xFFC1C6D8),
    surfaceContainerLowest = Color(0xFF0D0E15),
    surfaceContainerLow = BrandNight,
    surfaceContainer = Color(0xFF1E2033),
    surfaceContainerHigh = Color(0xFF272A3E),
    surfaceContainerHighest = Color(0xFF313549),
    outline = Color(0xFF8B91A6),
    outlineVariant = Color(0xFF3D4258),
)

@Composable
fun ApseTheme(dark: Boolean = isSystemInDarkTheme(), content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = if (dark) Dark else Light, content = content)
}
