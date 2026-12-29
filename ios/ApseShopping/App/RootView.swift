import ApseCore
import SwiftUI

struct RootView: View {
    let app: AppModel
    let push: PushRegistrar
    @State private var navigator = Navigator()
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        ZStack { content } // One stable view, so `.task` runs once and not again for each state.
            .environment(app)
            .environment(navigator)
            .environment(push)
            .task {
                push.connect(account: app.services.account) { link in app.pendingLink = link }
                await app.start()
                openPendingLink()
                await push.sync(isSignedIn: app.session.isSignedIn)
            }
            .onOpenURL { app.open($0) }
            .onContinueUserActivity(NSUserActivityTypeBrowsingWeb) { activity in
                if let url = activity.webpageURL { app.open(url) }
            }
            .onChange(of: app.pendingLink) { openPendingLink() }
            .onChange(of: app.config.value != nil) { openPendingLink() }
            .onChange(of: app.session.isSignedIn) { _, isSignedIn in
                if !isSignedIn { navigator.closeAccountPages() }
                Task { await push.sync(isSignedIn: isSignedIn) }
            }
            .onChange(of: scenePhase) { old, new in
                if new == .active, old == .background { Task { await app.resume() } }
            }
    }

    @ViewBuilder private var content: some View {
        if app.config.value != nil {
            MainTabs()
        } else if let message = app.config.errorMessage {
            ContentUnavailableView {
                Label("The shop could not be opened", systemImage: "wifi.exclamationmark")
            } description: {
                Text(message)
            } actions: {
                Button("Try again") { Task { await app.resume() } }.buttonStyle(.borderedProminent)
            }
        } else {
            ZStack {
                Color.brandDark.ignoresSafeArea()
                VStack(spacing: 24) {
                    Image("Logo").accessibilityLabel("ApseShopping")
                    ProgressView().tint(.white).accessibilityLabel("Opening the shop")
                }
            }
        }
    }

    /// Links wait until the shop has loaded, so they never open onto an empty screen.
    private func openPendingLink() {
        guard app.config.value != nil, let link = app.pendingLink else { return }
        app.pendingLink = nil
        navigator.follow(link)
        if link.requiresSignIn, app.session.state == .guest { navigator.isShowingSignIn = true }
    }
}

struct MainTabs: View {
    @Environment(AppModel.self) private var app
    @Environment(Navigator.self) private var navigator

    var body: some View {
        @Bindable var navigator = navigator
        let session = app.session
        TabView(selection: $navigator.tab) {
            stack(.home) { HomeView(catalogue: app.services.catalogue) }
                .tabItem { Label("Home", systemImage: "house") }.tag(AppTab.home)
            stack(.search) { SearchView(catalogue: app.services.catalogue) }
                .tabItem { Label("Search", systemImage: "magnifyingglass") }.tag(AppTab.search)
            stack(.services) { ServicesView(trade: app.services.trade) }
                .tabItem { Label("Services", systemImage: "calendar") }.tag(AppTab.services)
            stack(.cart) { CartView() }
                .tabItem { Label("Cart", systemImage: "cart") }.badge(app.cart.count).tag(AppTab.cart)
            stack(.account) { AccountView() }
                .tabItem { Label("Account", systemImage: "person") }.tag(AppTab.account)
        }
        .sheet(isPresented: $navigator.isShowingSignIn) {
            AuthView(session: app.session, account: app.services.account)
        }
        .alert("Signed out", isPresented: Binding(get: { session.endedNotice != nil }, set: { if !$0 { session.endedNotice = nil } })) {
            Button("Sign in") { navigator.isShowingSignIn = true }
            Button("Not now", role: .cancel) {}
        } message: {
            Text(session.endedNotice ?? "")
        }
    }

    private func stack(_ tab: AppTab, @ViewBuilder root: () -> some View) -> some View {
        NavigationStack(path: navigator.path(for: tab)) {
            root().navigationDestination(for: Route.self) { route in
                if let config = app.config.value { RouteView(route: route, config: config) }
            }
        }
    }
}
