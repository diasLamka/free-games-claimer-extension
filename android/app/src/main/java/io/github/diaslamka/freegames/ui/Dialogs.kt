package io.github.diaslamka.freegames.ui

import androidx.compose.foundation.border
import androidx.compose.material3.AlertDialog
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.RectangleShape
import androidx.compose.ui.unit.dp
import io.github.diaslamka.freegames.ui.theme.FreeGamesTheme

/**
 * Le dialogue de la charte : angles droits, bordure noire. C'est un bloc comme les autres, donc clair dans les deux themes
 * (les blocs le sont toujours) -- d'ou le theme clair pose autour, pour que textes et boutons y restent lisibles.
 */
@Composable
fun BrutDialog(
    onDismissRequest: () -> Unit,
    confirmButton: @Composable () -> Unit,
    modifier: Modifier = Modifier,
    dismissButton: (@Composable () -> Unit)? = null,
    title: (@Composable () -> Unit)? = null,
    text: (@Composable () -> Unit)? = null,
) {
    FreeGamesTheme(dark = false) {
        AlertDialog(
            onDismissRequest = onDismissRequest, confirmButton = confirmButton, modifier = modifier.border(3.dp, Color.Black),
            dismissButton = dismissButton, title = title, text = text,
            shape = RectangleShape, containerColor = Color.White, tonalElevation = 0.dp,
        )
    }
}
