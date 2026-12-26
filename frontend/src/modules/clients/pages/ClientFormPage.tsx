import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Card, CardContent } from "@/components/ui/card";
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
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div>
        <h1 className="text-xl font-semibold sm:text-2xl">Add client</h1>
        <Link to="/clients" className="text-sm text-primary hover:underline">
          Back to clients
        </Link>
      </div>

      <Card>
        <CardContent className="p-4 sm:p-6">
          <ClientForm
            initial={emptyClientForm}
            submitting={mutation.isPending}
            error={error}
            submitLabel="Add client"
            onSubmit={(values) => mutation.mutate(values)}
            onCancel={() => navigate("/clients")}
            extra={
              <fieldset className="flex flex-col gap-3">
                <legend className="text-sm font-semibold">Team</legend>
                <TeamFields
                  idPrefix="new-"
                  value={team}
                  onChange={setTeam}
                  disabled={mutation.isPending}
                />
                <p className="text-xs text-muted-foreground">
                  The client code is assigned automatically. A Manager (TL) who adds a client is its
                  TL unless another one is chosen.
                </p>
              </fieldset>
            }
          />
        </CardContent>
      </Card>
    </div>
  );
}
