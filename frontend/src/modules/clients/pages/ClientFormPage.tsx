import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { apiErrorText } from "@/lib/api";
import { clientKeys, createClient } from "../api";
import {
  ClientForm,
  clientFormToCreate,
  emptyClientForm,
  type ClientFormValues,
} from "../components/ClientForm";
import {
  TeamFields,
  emptyTeamForm,
  teamFormToCreate,
  type TeamFormValues,
} from "../components/TeamFields";

export function ClientFormPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [team, setTeam] = useState<TeamFormValues>(emptyTeamForm);
  const [error, setError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (values: ClientFormValues) =>
      createClient({ ...clientFormToCreate(values), ...teamFormToCreate(team) }),
    onSuccess: async (result) => {
      await queryClient.invalidateQueries({ queryKey: clientKeys.all });
      navigate(`/clients/${result.client.id}`, {
        replace: true,
        state: {
          notice: `Client added with code ${result.client.clientCode}.`,
          warning: result.warnings[0]?.message,
        },
      });
    },
    onError: (err) => setError(apiErrorText(err)),
  });

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col">
      <Link to="/clients" className="mb-3 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sls-lime">
        <ArrowLeft className="size-3.5" /> Back to clients
      </Link>
      <div>
        <span aria-hidden="true" className="mb-3 block h-[3px] w-[42px] bg-sls-lime" />
        <h1 className="text-[31px] font-semibold leading-tight tracking-[-0.012em]">Add client</h1>
        <p className="mt-[7px] text-[14.5px] text-muted-foreground">Add a new client to your firm's directory. The client code is assigned automatically.</p>
      </div>

      <div className="mt-6">
        <ClientForm
          initial={emptyClientForm}
          submitting={mutation.isPending}
          error={error}
          submitLabel="Add client"
          onSubmit={(values) => mutation.mutate(values)}
          onCancel={() => navigate("/clients")}
          extra={
            <fieldset className="flex flex-col gap-3.5 rounded-[14px] border border-black/10 bg-card p-4 sm:p-5">
              <legend className="px-1 text-[15px] font-semibold">Team</legend>
              <TeamFields
                idPrefix="new-"
                value={team}
                onChange={setTeam}
                disabled={mutation.isPending}
              />
              <p className="text-xs text-muted-foreground">
                A Manager (TL) who adds a client is its TL unless another one is chosen.
              </p>
            </fieldset>
          }
        />
      </div>
    </div>
  );
}
