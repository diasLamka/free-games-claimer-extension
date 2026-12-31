package io.github.diaslamka.freegames

import io.github.diaslamka.freegames.data.Rules
import io.github.diaslamka.freegames.model.AppState
import io.github.diaslamka.freegames.model.Settings
import io.github.diaslamka.freegames.model.Stores
import io.github.diaslamka.freegames.sources.JSON
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** GOG sur option (1.71.0) : coupe sur un telephone neuf, garde sur un telephone deja installe. */
class GogOptionTest {
    @Test
    fun aNewPhoneShowsGogButDoesNotClaimIt() = assertFalse(Rules.storeEnabled(Stores.GOG, Settings()))

    @Test
    fun aPhoneAlreadyInstalledKeepsItsChoice() {
        // Ce que la 1.70.0 ecrivait : tous les champs, meme ceux qu'on n'a jamais touches.
        val ecrit = JSON.encodeToString(AppState.serializer(), AppState(settings = Settings(claimGog = true)))
        assertTrue(ecrit.contains("\"claimGog\":true"))
        assertTrue(JSON.decodeFromString(AppState.serializer(), ecrit).settings.claimGog)
    }
}
