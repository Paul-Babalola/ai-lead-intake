import EnquiryForm from "../components/EnquiryForm";

export default function Home() {
  return (
    <main className="min-h-screen bg-gray-50 px-6 py-12">
      <div className="mx-auto max-w-2xl">
        <h1 className="text-3xl font-bold text-gray-900">Contact Us</h1>

        <p className="mt-2 mb-8 text-gray-600">
          Have a question? Send us an enquiry and we&apos;ll get back to
          you.{" "}
        </p>

        <div className="rounded-xl border bg-white p-6 shadow-sm">
          <EnquiryForm />
        </div>
      </div>
    </main>
  );
}
