package io.github.diaslamka.freegames

import io.github.diaslamka.freegames.data.Accounts
import io.github.diaslamka.freegames.model.AccountState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class AccountsTest {
    @Test
    fun googleAndFacebookSignInPagesAreRefused() {
        assertEquals("Google", Accounts.refusedProvider("https://accounts.google.com/o/oauth2/v2/auth?client_id=x&redirect_uri=y"))
        assertEquals("Google", Accounts.refusedProvider("https://accounts.google.com/signin/oauth/identifier?x=1"))
        assertEquals("Google", Accounts.refusedProvider("https://www.google.com/o/oauth2/auth?x=1"))
        assertEquals("Facebook", Accounts.refusedProvider("https://www.facebook.com/v19.0/dialog/oauth?client_id=1"))
        assertEquals("Facebook", Accounts.refusedProvider("https://m.facebook.com/login/?next=x"))
    }

    @Test
    fun storePagesAndLookalikesPass() {
        assertNull(Accounts.refusedProvider("https://www.epicgames.com/id/login?redirectUrl=https%3A%2F%2Fstore.epicgames.com%2F"))
        assertNull(Accounts.refusedProvider("https://www.epicgames.com/id/login/google"))
        assertNull(Accounts.refusedProvider("https://www.gog.com/#openlogin"))
        assertNull(Accounts.refusedProvider("https://accounts.google.com.evil.test/o/oauth2"))
        assertNull(Accounts.refusedProvider("https://www.google.com/search?q=epic"))
        assertNull(Accounts.refusedProvider("https://www.facebook.com/epicgames"))
        assertNull(Accounts.refusedProvider("not a url"))
        assertNull(Accounts.refusedProvider(null))
    }

    /** Sur quel compte (1.77.0) : ce que rend la page est du JSON, et une adresse n'est pas un pseudo. */
    @Test
    fun aStorePageNameIsCleanedAndNeverAnAddress() {
        assertEquals("Kira", Accounts.cleanName("\"  Kira \\n\""))
        for (bad in listOf(null, "null", "\"null\"", "\"\"", "\"a@b.fr\"", "\"" + "x".repeat(41) + "\"")) assertNull(bad, Accounts.cleanName(bad))
        assertNull(Accounts.nameScript("amazon"))
    }

    @Test
    fun aReadingWithoutANameKeepsTheOneBeforeUnlessTheSessionIsLost() {
        val prev = AccountState(Accounts.OK, 1, name = "Kira")
        assertEquals("Kira", Accounts.keepName(AccountState(Accounts.PRESENT, 2), prev).name)
        assertEquals("Bob", Accounts.keepName(AccountState(Accounts.OK, 2, name = "Bob"), prev).name)
        assertNull(Accounts.keepName(AccountState(Accounts.LOGGED_OUT, 2), prev).name)
    }
}
