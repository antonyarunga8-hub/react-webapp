import ApseCore
import SwiftUI

struct TicketsView: View {
    @State private var model: TicketsViewModel
    @State private var isWriting = false
    init(support: SupportRepository) { _model = State(initialValue: TicketsViewModel(support: support)) }

    var body: some View {
        LoaderView(loader: model.loader) { tickets in
            ActionMessages(actions: model.actions).plainRow()
            if tickets.isEmpty { EmptyRow(title: "No requests", icon: "questionmark.bubble", message: "Questions you send us will appear here.") }
            ForEach(tickets) { ticket in
                NavigationLink(value: Route.ticket(ticket.id)) {
                    VStack(alignment: .leading, spacing: 4) {
                        HStack { Text(ticket.subject).font(.headline); Spacer(); StatusBadge(status: ticket.status) }
                        Text("\(ticket.number), updated \(ticket.updatedAt.formatted(.relative(presentation: .named)))").font(.subheadline).foregroundStyle(.secondary)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
        .navigationTitle("Support")
        .toolbar { Button("New request", systemImage: "plus") { isWriting = true } }
        .sheet(isPresented: $isWriting) { NewTicketSheet(draft: TicketDraft(), model: model) }
    }
}

struct NewTicketSheet: View {
    @State private var draft: TicketDraft
    @State private var model: TicketsViewModel

    init(draft: TicketDraft, model: TicketsViewModel) {
        _draft = State(initialValue: draft)
        _model = State(initialValue: model)
    }

    private var isReady: Bool {
        draft.subject.trimmingCharacters(in: .whitespacesAndNewlines).count >= 3 && draft.body.trimmingCharacters(in: .whitespacesAndNewlines).count >= 5
    }

    var body: some View {
        FormSheet(title: "Contact support", action: "Send", isReady: isReady, runner: model.actions, submit: { await model.open(draft) }) {
            Picker("About", selection: $draft.category) { ForEach(TicketDraft.Category.allCases) { Text($0.label).tag($0) } }
            TextField("Subject", text: $draft.subject)
            TextField("How can we help?", text: $draft.body, axis: .vertical).lineLimit(5...14)
        }
    }
}

struct TicketDetailView: View {
    @State private var model: TicketDetailViewModel
    @State private var rating = 0
    init(id: String, support: SupportRepository) { _model = State(initialValue: TicketDetailViewModel(id: id, support: support)) }

    var body: some View {
        LoaderView(loader: model.loader) { ticket in
            ActionMessages(actions: model.actions).plainRow()
            Section {
                Text(ticket.subject).font(.title3.bold())
                LabeledContent("Status") { StatusBadge(status: ticket.status) }
            }
            Section("Messages") {
                ForEach(ticket.messages) { MessageRow(sender: $0.fromStaff ? "Support" : "You", text: $0.body, at: $0.at) }
                if ticket.canReply { MessageComposer(prompt: "Reply", isSending: model.actions.isRunning) { await model.reply($0) } }
                else { Text("This request is closed. Open a new one if you need more help.") }
            }
            if ticket.canRate {
                Section("How did we do?") {
                    StarPicker(rating: $rating)
                    Button("Send rating") { Task { await model.rate(rating) } }.disabled(rating == 0 || model.actions.isRunning)
                }
            }
        }
        .navigationTitle(model.loader.value?.number ?? "Request")
    }
}
