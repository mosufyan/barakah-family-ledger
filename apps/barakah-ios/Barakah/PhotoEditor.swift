import SwiftUI

/// Move and zoom a photo until the circle shows the right part of it.
struct PhotoEditor: View {
    struct Picture: Identifiable { let id = UUID(); let image: UIImage }

    let picture: UIImage
    /// Gives back the chosen square. Throws when it could not be saved.
    let save: (UIImage) async throws -> Void

    @Environment(\.dismiss) private var dismiss
    @State private var zoom = 1.0
    @State private var offset = CGSize.zero
    @State private var saving = false
    @State private var problem: String?
    @GestureState private var pinch = 1.0
    @GestureState private var drag = CGSize.zero

    private static let side = 300.0
    private static let zooms = 1.0...5.0

    private var liveZoom: Double { Self.held(zoom * pinch) }
    private var liveOffset: CGSize {
        kept(CGSize(width: offset.width + drag.width, height: offset.height + drag.height), at: liveZoom)
    }

    var body: some View {
        NavigationStack {
            VStack(spacing: 28) {
                Spacer(minLength: 0)
                photo
                    .accessibilityElement()
                    .accessibilityLabel("Your photo")
                    .accessibilityValue("Zoom \(Int(liveZoom * 100)) percent")
                    .accessibilityHint("Swipe up or down to zoom")
                    .accessibilityAdjustableAction { set(zoom: zoom + ($0 == .increment ? 0.25 : -0.25)) }
                Text("Drag to move. Pinch or use the slider to zoom.")
                    .font(.subheadline).foregroundStyle(Color.soft).multilineTextAlignment(.center)
                HStack(spacing: 14) {
                    Image(systemName: "minus.magnifyingglass").accessibilityHidden(true)
                    Slider(value: Binding(get: { zoom }, set: { set(zoom: $0) }), in: Self.zooms) { Text("Zoom") }
                    Image(systemName: "plus.magnifyingglass").accessibilityHidden(true)
                }
                .foregroundStyle(Color.soft)
                if let problem { Text(problem).font(.subheadline).foregroundStyle(Color("Bad")).multilineTextAlignment(.center) }
                Spacer(minLength: 0)
            }
            .padding(24)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .background(Color("Page"))
            .navigationTitle("Edit photo")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() }.disabled(saving) }
                ToolbarItem(placement: .confirmationAction) {
                    if saving { ProgressView() } else { Button("Save") { keep() } }
                }
            }
        }
        // A drag moves the photo, so it must not also close the sheet.
        .interactiveDismissDisabled()
    }

    private var photo: some View {
        let size = fitted(at: liveZoom)
        return Image(uiImage: picture).resizable()
            .frame(width: size.width, height: size.height)
            .offset(liveOffset)
            .frame(width: Self.side, height: Self.side)
            .clipShape(.circle)
            .overlay(Circle().strokeBorder(Color("Brand").opacity(0.5), lineWidth: 2))
            .contentShape(.circle)
            .gesture(
                DragGesture(minimumDistance: 0).updating($drag) { value, state, _ in state = value.translation }
                    .onEnded { offset = kept(CGSize(width: offset.width + $0.translation.width, height: offset.height + $0.translation.height), at: zoom) }
                    .simultaneously(with: MagnifyGesture().updating($pinch) { value, state, _ in state = value.magnification }
                        .onEnded { set(zoom: zoom * $0.magnification) })
            )
            .disabled(saving)
    }

    private static func held(_ value: Double) -> Double { min(max(value, zooms.lowerBound), zooms.upperBound) }

    /// The whole photo's size when its short edge fills the circle, times the zoom.
    private func fitted(at zoom: Double) -> CGSize {
        let short = max(1, min(picture.size.width, picture.size.height))
        return CGSize(width: picture.size.width / short * Self.side * zoom, height: picture.size.height / short * Self.side * zoom)
    }

    /// Never so far that an empty edge shows inside the circle.
    private func kept(_ offset: CGSize, at zoom: Double) -> CGSize {
        let size = fitted(at: zoom)
        let x = (size.width - Self.side) / 2, y = (size.height - Self.side) / 2
        return CGSize(width: min(max(offset.width, -x), x), height: min(max(offset.height, -y), y))
    }

    /// Zooms about the middle of the circle.
    private func set(zoom next: Double) {
        let next = Self.held(next), change = next / zoom
        offset = kept(CGSize(width: offset.width * change, height: offset.height * change), at: next)
        zoom = next
    }

    private func keep() {
        saving = true
        problem = nil
        Task {
            defer { saving = false }
            do { try await save(square()); dismiss() } catch { problem = Assistant.words(error) }
        }
    }

    /// What the circle shows. Redrawing also drops the camera's details, such as where it was taken.
    private func square() -> UIImage {
        let size = fitted(at: zoom)
        let format = UIGraphicsImageRendererFormat()
        format.scale = 2
        return UIGraphicsImageRenderer(size: CGSize(width: Self.side, height: Self.side), format: format).image { _ in
            picture.draw(in: CGRect(
                x: (Self.side - size.width) / 2 + offset.width, y: (Self.side - size.height) / 2 + offset.height,
                width: size.width, height: size.height
            ))
        }
    }
}

/// The phone's own camera, for a profile photo. The picture goes to the editor, not to Photos.
struct Camera: UIViewControllerRepresentable {
    let taken: (UIImage) -> Void
    @Environment(\.dismiss) private var dismiss

    func makeUIViewController(context: Context) -> UIImagePickerController {
        let camera = UIImagePickerController()
        camera.sourceType = .camera
        if UIImagePickerController.isCameraDeviceAvailable(.front) { camera.cameraDevice = .front }
        camera.delegate = context.coordinator
        return camera
    }

    func updateUIViewController(_ camera: UIImagePickerController, context: Context) {}
    func makeCoordinator() -> Coordinator { Coordinator(self) }

    final class Coordinator: NSObject, UIImagePickerControllerDelegate, UINavigationControllerDelegate {
        private let camera: Camera
        init(_ camera: Camera) { self.camera = camera }

        func imagePickerController(_ picker: UIImagePickerController, didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
            if let picture = info[.originalImage] as? UIImage { camera.taken(picture) }
            camera.dismiss()
        }

        func imagePickerControllerDidCancel(_ picker: UIImagePickerController) { camera.dismiss() }
    }
}
